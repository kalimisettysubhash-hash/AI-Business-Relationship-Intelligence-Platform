import { HindsightClient } from '@vectorize-io/hindsight-client';
import type Database from 'better-sqlite3';
import { getEnvConfig } from '../config.js';

export interface HindsightStatus {
  mode: 'cloud' | 'local' | 'demo';
  connected: boolean;
  isDemo: boolean;
  apiUrl: string;
  version?: string;
  error?: string;
}

export interface RecalledMemory {
  id: string;
  text: string;
  type: string;
  context?: string | null;
  occurred_start?: string | null;
  isDemo: boolean;
}

export interface RetainResult {
  success: boolean;
  status: 'retained' | 'failed' | 'demo';
  mode: 'cloud' | 'local' | 'demo';
  bankId: string;
  error?: string;
  latencyMs: number;
}

export interface RecallResultSet {
  success: boolean;
  mode: 'cloud' | 'local' | 'demo';
  isDemo: boolean;
  memories: RecalledMemory[];
  error?: string;
  latencyMs: number;
}

export interface ReflectResultSet {
  success: boolean;
  mode: 'cloud' | 'local' | 'demo';
  isDemo: boolean;
  text: string;
  error?: string;
  latencyMs: number;
}

export function getEffectiveHindsightConfig(db: Database.Database) {
  const env = getEnvConfig();
  const modeRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('hindsight_mode') as { value: string } | undefined;
  const urlRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('hindsight_api_url') as { value: string } | undefined;

  const mode = (modeRow?.value as 'cloud' | 'local' | 'demo' | undefined) || env.hindsightMode;
  const apiUrl = (urlRow?.value || env.hindsightApiUrl || 'https://api.hindsight.vectorize.io').replace(/\/+$/, '');
  const apiKey = env.hindsightApiKey;

  // If mode is cloud but no API key is set, we must fall back to demo mode honestly
  const resolvedMode: 'cloud' | 'local' | 'demo' =
    mode === 'cloud' && !apiKey ? 'demo' : mode;

  return {
    mode: resolvedMode,
    apiUrl,
    apiKey,
    bankPrefix: env.hindsightBankPrefix,
  };
}

function createClient(apiUrl: string, apiKey?: string): HindsightClient {
  return new HindsightClient({
    baseUrl: apiUrl,
    ...(apiKey ? { apiKey } : {}),
  });
}

export async function getHindsightConnectionStatus(db: Database.Database): Promise<HindsightStatus> {
  const cfg = getEffectiveHindsightConfig(db);
  if (cfg.mode === 'demo') {
    return {
      mode: 'demo',
      connected: false,
      isDemo: true,
      apiUrl: cfg.apiUrl,
      error: 'No Hindsight credentials or local server configured. Running in clearly labelled Demo Memory Mode.',
    };
  }

  try {
    const client = createClient(cfg.apiUrl, cfg.apiKey);
    const versionInfo = await client.getVersion();
    return {
      mode: cfg.mode,
      connected: true,
      isDemo: false,
      apiUrl: cfg.apiUrl,
      version: (versionInfo as { version?: string })?.version || 'connected',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Hindsight server';
    return {
      mode: cfg.mode,
      connected: false,
      isDemo: false,
      apiUrl: cfg.apiUrl,
      error: message,
    };
  }
}

function logMemoryOp(
  db: Database.Database,
  params: {
    customerId?: number | null;
    interactionId?: number | null;
    operation: 'retain' | 'recall' | 'reflect';
    bankId: string;
    queryOrSummary: string;
    status: 'success' | 'failed' | 'demo';
    mode: 'cloud' | 'local' | 'demo';
    details: string;
    latencyMs: number;
  }
) {
  db.prepare(`
    INSERT INTO memory_logs (
      customer_id, interaction_id, operation, bank_id, query_or_summary,
      status, mode, details, latency_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.customerId ?? null,
    params.interactionId ?? null,
    params.operation,
    params.bankId,
    params.queryOrSummary.slice(0, 500),
    params.status,
    params.mode,
    params.details.slice(0, 1000),
    params.latencyMs
  );
}

export async function retainCustomerMemory(
  db: Database.Database,
  params: {
    customerId: number;
    interactionId?: number | null;
    bankId: string;
    content: string;
    context?: string;
    memoryType?: string;
    metadata?: Record<string, string>;
  }
): Promise<RetainResult> {
  const start = Date.now();
  const cfg = getEffectiveHindsightConfig(db);

  if (cfg.mode === 'demo') {
    db.prepare(`
      INSERT INTO demo_memories (customer_id, interaction_id, bank_id, memory_type, content)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      params.customerId,
      params.interactionId ?? null,
      params.bankId,
      params.memoryType || 'experience',
      params.content
    );
    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      interactionId: params.interactionId,
      operation: 'retain',
      bankId: params.bankId,
      queryOrSummary: params.content,
      status: 'demo',
      mode: 'demo',
      details: 'Stored in local Demo Memory table (Hindsight Cloud/Local not connected)',
      latencyMs,
    });
    return {
      success: true,
      status: 'demo',
      mode: 'demo',
      bankId: params.bankId,
      latencyMs,
    };
  }

  try {
    const client = createClient(cfg.apiUrl, cfg.apiKey);
    const response = await client.retain(params.bankId, params.content, {
      context: params.context,
      metadata: {
        customer_id: String(params.customerId),
        ...(params.interactionId ? { interaction_id: String(params.interactionId) } : {}),
        ...(params.metadata || {}),
      },
      timestamp: new Date(),
    });
    const latencyMs = Date.now() - start;
    if (!response.success) {
      throw new Error('Hindsight retain returned success=false');
    }

    logMemoryOp(db, {
      customerId: params.customerId,
      interactionId: params.interactionId,
      operation: 'retain',
      bankId: params.bankId,
      queryOrSummary: params.content,
      status: 'success',
      mode: cfg.mode,
      details: `Retained ${response.items_count} memory item(s) in Hindsight bank ${response.bank_id}`,
      latencyMs,
    });

    return {
      success: true,
      status: 'retained',
      mode: cfg.mode,
      bankId: params.bankId,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const message = err instanceof Error ? err.message : 'Hindsight retain failed';
    logMemoryOp(db, {
      customerId: params.customerId,
      interactionId: params.interactionId,
      operation: 'retain',
      bankId: params.bankId,
      queryOrSummary: params.content,
      status: 'failed',
      mode: cfg.mode,
      details: `Error: ${message}`,
      latencyMs,
    });
    return {
      success: false,
      status: 'failed',
      mode: cfg.mode,
      bankId: params.bankId,
      error: message,
      latencyMs,
    };
  }
}

export async function recallCustomerMemories(
  db: Database.Database,
  params: {
    customerId: number;
    bankId: string;
    query: string;
    limit?: number;
  }
): Promise<RecallResultSet> {
  const start = Date.now();
  const cfg = getEffectiveHindsightConfig(db);
  const limit = params.limit ?? 10;

  if (cfg.mode === 'demo') {
    const rows = db
      .prepare('SELECT id, content, memory_type, created_at FROM demo_memories WHERE customer_id = ? ORDER BY created_at DESC, id DESC')
      .all(params.customerId) as Array<{ id: number; content: string; memory_type: string; created_at: string }>;

    const tokens = params.query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);

    const scored = rows.map((row) => {
      const lower = row.content.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) score += 1;
      }
      return { row, score };
    });

    scored.sort((a, b) => b.score - a.score || b.row.id - a.row.id);
    const selected = scored.slice(0, limit).map(({ row }) => ({
      id: `demo-${row.id}`,
      text: row.content,
      type: row.memory_type,
      context: 'Demo memory store',
      occurred_start: row.created_at,
      isDemo: true,
    }));

    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'recall',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'demo',
      mode: 'demo',
      details: `Recalled ${selected.length} demo memory item(s) for customer #${params.customerId}`,
      latencyMs,
    });

    return {
      success: true,
      mode: 'demo',
      isDemo: true,
      memories: selected,
      latencyMs,
    };
  }

  try {
    const client = createClient(cfg.apiUrl, cfg.apiKey);
    const response = await client.recall(params.bankId, params.query, {
      maxTokens: 2048,
    });

    const memories: RecalledMemory[] = (response.results || []).slice(0, limit).map((item) => ({
      id: item.id,
      text: item.text,
      type: item.type || 'memory',
      context: item.context ?? null,
      occurred_start: item.occurred_start ?? null,
      isDemo: false,
    }));

    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'recall',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'success',
      mode: cfg.mode,
      details: `Recalled ${memories.length} memory item(s) from Hindsight`,
      latencyMs,
    });

    return {
      success: true,
      mode: cfg.mode,
      isDemo: false,
      memories,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const message = err instanceof Error ? err.message : 'Hindsight recall failed';
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'recall',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: `Error: ${message}`,
      latencyMs,
    });
    return {
      success: false,
      mode: cfg.mode,
      isDemo: false,
      memories: [],
      error: message,
      latencyMs,
    };
  }
}

export async function reflectCustomerMemories(
  db: Database.Database,
  params: {
    customerId: number;
    bankId: string;
    query: string;
    context?: string;
  }
): Promise<ReflectResultSet> {
  const start = Date.now();
  const cfg = getEffectiveHindsightConfig(db);

  if (cfg.mode === 'demo') {
    const memories = db
      .prepare('SELECT content, memory_type, created_at FROM demo_memories WHERE customer_id = ? ORDER BY id DESC LIMIT 15')
      .all(params.customerId) as Array<{ content: string; memory_type: string; created_at: string }>;

    const text =
      memories.length > 0
        ? `[Demo Memory Reflection] Based on ${memories.length} stored memory item(s):\n` +
          memories.map((m) => `• (${m.memory_type}) ${m.content}`).join('\n')
        : '[Demo Memory Reflection] No memories recorded yet for this customer.';

    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'reflect',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'demo',
      mode: 'demo',
      details: `Synthesized demo reflection from ${memories.length} local demo memories`,
      latencyMs,
    });
    return {
      success: true,
      mode: 'demo',
      isDemo: true,
      text,
      latencyMs,
    };
  }

  try {
    const client = createClient(cfg.apiUrl, cfg.apiKey);
    const response = await client.reflect(params.bankId, params.query, {
      context: params.context,
    });
    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'reflect',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'success',
      mode: cfg.mode,
      details: 'Hindsight reflect completed successfully',
      latencyMs,
    });
    return {
      success: true,
      mode: cfg.mode,
      isDemo: false,
      text: response.text || '',
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const message = err instanceof Error ? err.message : 'Hindsight reflect failed';
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'reflect',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: `Error: ${message}`,
      latencyMs,
    });
    return {
      success: false,
      mode: cfg.mode,
      isDemo: false,
      text: '',
      error: message,
      latencyMs,
    };
  }
}
