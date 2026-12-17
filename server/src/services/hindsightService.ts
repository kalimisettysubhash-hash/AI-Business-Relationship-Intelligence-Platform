import { HindsightClient, HindsightError } from '@vectorize-io/hindsight-client';
import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';
import { getEnvConfig } from '../config.js';
import { validateApprovedHttpUrl } from './urlSafety.js';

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
  metadata?: Record<string, string> | null;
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

export interface BankProvisioningClient {
  getBankConfig(bankId: string): Promise<unknown>;
  createBank(bankId: string): Promise<unknown>;
}

export interface BankProvisioningResult {
  customerId: number;
  bankId: string;
  mode: 'cloud' | 'local' | 'demo';
  status: 'created' | 'already_exists' | 'dry_run' | 'failed' | 'demo';
  success: boolean;
  error?: string;
}

export interface ExistingBankProvisioningSummary {
  checked: number;
  created: number;
  alreadyExists: number;
  dryRun: number;
  failed: number;
  results: BankProvisioningResult[];
}

export function getEffectiveHindsightConfig(db: Database.Database) {
  const env = getEnvConfig();
  const modeRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('hindsight_mode') as { value: string } | undefined;
  const urlRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('hindsight_api_url') as { value: string } | undefined;

  const mode = (modeRow?.value as 'cloud' | 'local' | 'demo' | undefined) || env.hindsightMode;
  const apiUrl = (urlRow?.value || env.hindsightApiUrl || 'https://api.hindsight.vectorize.io').replace(/\/+$/, '');
  const apiKey = env.hindsightApiKey;

  return {
    mode,
    apiUrl,
    apiKey,
    bankPrefix: env.hindsightBankPrefix,
  };
}

function createClient(cfg: ReturnType<typeof getEffectiveHindsightConfig>): HindsightClient {
  if (cfg.mode === 'cloud' && !cfg.apiKey) {
    throw new Error('HINDSIGHT_API_KEY is required when Hindsight mode is cloud.');
  }
  const validation = validateApprovedHttpUrl(cfg.apiUrl);
  if (!validation.ok) throw new Error(validation.error);
  return new HindsightClient({
    baseUrl: cfg.apiUrl,
    ...(cfg.apiKey ? { apiKey: cfg.apiKey } : {}),
  });
}

export function sanitizeHindsightError(err: unknown): string {
  const message = err instanceof Error ? err.message : 'Hindsight operation failed';
  return message
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
    .replace(/\b(api[_ -]?key|authorization|access[_ -]?token)\s*[:=]\s*(['"]?)[^'"\s,}]+/gi, '$1=[REDACTED]')
    .replace(/([?&](?:api[_-]?key|access[_-]?token)=)[^&\s]+/gi, '$1[REDACTED]')
    .slice(0, 500);
}

function logBankProvisioning(
  db: Database.Database,
  result: BankProvisioningResult,
  details: string
): void {
  db.prepare(`
    INSERT INTO hindsight_bank_provisioning_logs (
      customer_id, bank_id, operation, status, success, mode, details
    ) VALUES (?, ?, 'provision', ?, ?, ?, ?)
  `).run(
    db.prepare('SELECT id FROM customers WHERE id = ?').get(result.customerId) ? result.customerId : null,
    result.bankId,
    result.status,
    result.success ? 1 : 0,
    result.mode,
    details.slice(0, 1000)
  );
}

function provisioningFailure(
  db: Database.Database,
  params: { customerId: number; bankId: string },
  mode: 'cloud' | 'local' | 'demo',
  status: 'failed' | 'demo',
  err: unknown
): BankProvisioningResult {
  const error = status === 'demo'
    ? 'Hindsight is in demo mode; no live memory bank was provisioned.'
    : sanitizeHindsightError(err);
  const result: BankProvisioningResult = {
    ...params,
    mode,
    status,
    success: false,
    error,
  };
  logBankProvisioning(db, result, status === 'demo' ? error : `Provisioning failed (${errorType(err)}).`);
  return result;
}

function errorType(err: unknown): string {
  if (err instanceof HindsightError) return `HTTP ${err.statusCode}`;
  return err instanceof Error ? err.name : 'unknown error';
}

function customerBankMappingError(
  db: Database.Database,
  customerId: number,
  bankId: string
): string | undefined {
  const customer = db.prepare('SELECT hindsight_bank_id FROM customers WHERE id = ?').get(customerId) as
    | { hindsight_bank_id: string }
    | undefined;
  if (!customer) return `Customer #${customerId} was not found; Hindsight operation was not run.`;
  if (!customer.hindsight_bank_id || customer.hindsight_bank_id !== bankId) {
    return `Hindsight bank mapping does not match customer #${customerId}; operation was not run.`;
  }
  return undefined;
}

async function provisionBankWithClient(
  db: Database.Database,
  client: BankProvisioningClient,
  mode: 'cloud' | 'local',
  params: { customerId: number; bankId: string },
  dryRun = false
): Promise<BankProvisioningResult> {
  try {
    await client.getBankConfig(params.bankId);
    const result: BankProvisioningResult = {
      ...params,
      mode,
      status: 'already_exists',
      success: true,
    };
    logBankProvisioning(db, result, 'Bank already exists; no changes made.');
    return result;
  } catch (err) {
    if (!(err instanceof HindsightError) || err.statusCode !== 404) {
      return provisioningFailure(db, params, mode, 'failed', err);
    }
  }

  if (dryRun) {
    const result: BankProvisioningResult = {
      ...params,
      mode,
      status: 'dry_run',
      success: false,
    };
    logBankProvisioning(db, result, 'Bank is missing; dry run did not create it.');
    return result;
  }

  try {
    const created = await client.createBank(params.bankId) as { bank_id?: unknown } | null;
    if (typeof created?.bank_id === 'string' && created.bank_id !== params.bankId) {
      throw new Error('Hindsight returned a different bank ID');
    }
    const verified = await client.getBankConfig(params.bankId) as { bank_id?: unknown } | null;
    if (typeof verified?.bank_id === 'string' && verified.bank_id !== params.bankId) {
      throw new Error('Hindsight bank verification returned a different bank ID');
    }
    const result: BankProvisioningResult = {
      ...params,
      mode,
      status: 'created',
      success: true,
    };
    logBankProvisioning(db, result, 'Created Hindsight memory bank.');
    return result;
  } catch (err) {
    return provisioningFailure(db, params, mode, 'failed', err);
  }
}

export async function provisionCustomerMemoryBank(
  db: Database.Database,
  params: { customerId: number; bankId: string },
  options: { client?: BankProvisioningClient; dryRun?: boolean } = {}
): Promise<BankProvisioningResult> {
  const cfg = getEffectiveHindsightConfig(db);
  const mappingError = customerBankMappingError(db, params.customerId, params.bankId);
  if (mappingError) return provisioningFailure(db, params, cfg.mode, 'failed', mappingError);
  if (cfg.mode === 'demo') {
    return provisioningFailure(db, params, 'demo', 'demo', undefined);
  }

  let client = options.client;
  if (!client) {
    try {
      client = createClient(cfg);
    } catch (err) {
      return provisioningFailure(db, params, cfg.mode, 'failed', err);
    }
  }
  return provisionBankWithClient(db, client, cfg.mode, params, options.dryRun);
}

export async function provisionExistingCustomerBanks(
  db: Database.Database,
  options: { client?: BankProvisioningClient; dryRun?: boolean } = {}
): Promise<ExistingBankProvisioningSummary> {
  const customers = db
    .prepare('SELECT id, hindsight_bank_id FROM customers ORDER BY id')
    .all() as Array<{ id: number; hindsight_bank_id: string }>;
  const cfg = getEffectiveHindsightConfig(db);
  let client = options.client;
  let clientError: unknown;

  if (cfg.mode !== 'demo' && !client) {
    try {
      client = createClient(cfg);
    } catch (err) {
      clientError = err;
    }
  }

  const results: BankProvisioningResult[] = [];
  for (const customer of customers) {
    const params = { customerId: customer.id, bankId: customer.hindsight_bank_id };
    if (cfg.mode === 'demo') {
      results.push(provisioningFailure(db, params, 'demo', 'demo', undefined));
    } else if (clientError) {
      results.push(provisioningFailure(db, params, cfg.mode, 'failed', clientError));
    } else if (!client) {
      results.push(provisioningFailure(db, params, cfg.mode, 'failed', 'Hindsight client is unavailable'));
    } else {
      results.push(await provisionBankWithClient(db, client, cfg.mode, params, options.dryRun));
    }
  }

  return {
    checked: results.length,
    created: results.filter((result) => result.status === 'created').length,
    alreadyExists: results.filter((result) => result.status === 'already_exists').length,
    dryRun: results.filter((result) => result.status === 'dry_run').length,
    failed: results.filter((result) => result.status === 'failed' || result.status === 'demo').length,
    results,
  };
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
    const client = createClient(cfg);
    const versionInfo = await client.getVersion();
    return {
      mode: cfg.mode,
      connected: true,
      isDemo: false,
      apiUrl: cfg.apiUrl,
      version: (versionInfo as { version?: string })?.version || 'connected',
    };
  } catch (err) {
    const message = sanitizeHindsightError(err);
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
    params.customerId != null && db.prepare('SELECT id FROM customers WHERE id = ?').get(params.customerId)
      ? params.customerId
      : null,
    params.interactionId ?? null,
    params.operation,
    params.bankId,
    '[content redacted]',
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
  const mappingError = customerBankMappingError(db, params.customerId, params.bankId);
  if (mappingError) {
    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      interactionId: params.interactionId,
      operation: 'retain',
      bankId: params.bankId,
      queryOrSummary: params.content,
      status: 'failed',
      mode: cfg.mode,
      details: mappingError,
      latencyMs,
    });
    return { success: false, status: 'failed', mode: cfg.mode, bankId: params.bankId, error: mappingError, latencyMs };
  }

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
    const client = createClient(cfg);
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
    const message = sanitizeHindsightError(err);
    logMemoryOp(db, {
      customerId: params.customerId,
      interactionId: params.interactionId,
      operation: 'retain',
      bankId: params.bankId,
      queryOrSummary: params.content,
      status: 'failed',
      mode: cfg.mode,
      details: `Hindsight retain failed (${errorType(err)}).`,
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
  const mappingError = customerBankMappingError(db, params.customerId, params.bankId);
  if (mappingError) {
    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'recall',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: mappingError,
      latencyMs,
    });
    return { success: false, mode: cfg.mode, isDemo: cfg.mode === 'demo', memories: [], error: mappingError, latencyMs };
  }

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
    const client = createClient(cfg);
    const response = await client.recall(params.bankId, params.query, {
      maxTokens: 2048,
    });

    const memories: RecalledMemory[] = (response.results || []).slice(0, limit).map((item) => ({
      id: item.id,
      text: item.text,
      type: item.type || 'memory',
      context: item.context ?? null,
      occurred_start: item.occurred_start ?? null,
      metadata: item.metadata ?? null,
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
    const message = sanitizeHindsightError(err);
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'recall',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: `Hindsight recall failed (${errorType(err)}).`,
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
  const mappingError = customerBankMappingError(db, params.customerId, params.bankId);
  if (mappingError) {
    const latencyMs = Date.now() - start;
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'reflect',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: mappingError,
      latencyMs,
    });
    return { success: false, mode: cfg.mode, isDemo: cfg.mode === 'demo', text: '', error: mappingError, latencyMs };
  }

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
    const client = createClient(cfg);
    const response = await client.reflect(params.bankId, params.query, {
      context: params.context || `Customer #${params.customerId}`,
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
    const message = sanitizeHindsightError(err);
    logMemoryOp(db, {
      customerId: params.customerId,
      operation: 'reflect',
      bankId: params.bankId,
      queryOrSummary: params.query,
      status: 'failed',
      mode: cfg.mode,
      details: `Hindsight reflect failed (${errorType(err)}).`,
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
