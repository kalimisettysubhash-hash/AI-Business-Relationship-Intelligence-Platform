import { randomUUID } from 'node:crypto';
import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { HindsightClient, HindsightError } from '@vectorize-io/hindsight-client';
import { getEnvConfig } from '../config.js';
import { SCHEMA_SQL } from '../db/schema.js';
import {
  provisionCustomerMemoryBank,
  provisionExistingCustomerBanks,
  recallCustomerMemories,
  reflectCustomerMemories,
  retainCustomerMemory,
  sanitizeHindsightError,
} from '../services/hindsightService.js';
import { validateApprovedHttpUrl } from '../services/urlSafety.js';

const cloudDescribe = process.env.RUN_HINDSIGHT_CLOUD_TESTS === 'true' ? describe : describe.skip;
const testDirectory = path.dirname(fileURLToPath(import.meta.url));

async function startAssistantBackend(bankIds: [string, string]): Promise<{ child: ChildProcess; baseUrl: string }> {
  const child = fork(path.join(testDirectory, 'assistantMemoryWorker.ts'), [], {
    cwd: path.resolve(testDirectory, '../..'),
    execArgv: ['--import', 'tsx'],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      AUTH_ENABLED: 'false',
      SUPPORTMIND_E2E_BANK_A: bankIds[0],
      SUPPORTMIND_E2E_BANK_B: bankIds[1],
    },
    silent: true,
  });
  child.stdout?.resume();
  child.stderr?.resume();

  const ready = await new Promise<{ type: string; port: number }>((resolve, reject) => {
    child.once('message', (message) => resolve(message as { type: string; port: number }));
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Synthetic backend exited before ready (code ${code ?? 'unknown'}).`)));
  });
  if (ready.type !== 'ready' || !Number.isInteger(ready.port)) {
    child.kill();
    throw new Error('Synthetic backend did not report a valid listening port.');
  }
  return { child, baseUrl: `http://127.0.0.1:${ready.port}` };
}

async function stopAssistantBackend(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.send({ type: 'shutdown' });
  await Promise.race([
    once(child, 'exit'),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);
  if (child.exitCode === null && child.signalCode === null) child.kill();
}

async function postAssistant(baseUrl: string, customerId: number, question: string) {
  const response = await fetch(`${baseUrl}/api/assistant/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer_id: customerId, question }),
  });
  return { status: response.status, body: await response.json() };
}

cloudDescribe('real Hindsight Cloud integration', () => {
  it('provisions isolated banks and uses each only for its customer retain, recall, and reflect', async () => {
    const config = getEnvConfig();
    if (config.hindsightMode !== 'cloud' || !config.hindsightApiKey) {
      throw new Error('Set HINDSIGHT_MODE=cloud and configure HINDSIGHT_API_KEY to run this opt-in test.');
    }

    const urlValidation = validateApprovedHttpUrl(config.hindsightApiUrl);
    if (!urlValidation.ok) throw new Error(urlValidation.error);
    const client = new HindsightClient({
      baseUrl: config.hindsightApiUrl,
      apiKey: config.hindsightApiKey,
    });
    const marker = randomUUID();

    async function createUnusedBankId(suffix: string): Promise<string> {
      const bankId = `supportmind-test-${marker}-${suffix}`;
      try {
        await client.getBankConfig(bankId);
        throw new Error('Generated Hindsight test bank ID already exists; refusing to reuse it.');
      } catch (err) {
        if (!(err instanceof HindsightError) || err.statusCode !== 404) {
          throw new Error(sanitizeHindsightError(err));
        }
      }
      return bankId;
    }

    const firstBankId = await createUnusedBankId('alpha');
    const secondBankId = await createUnusedBankId('beta');
    const db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('hindsight_mode', 'cloud')").run();

    try {
      const addTestCustomer = db.prepare(`
        INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
        VALUES (?, 'Synthetic test', 'Test Contact', ?, ?)
      `);
      const firstCustomerId = Number(addTestCustomer.run(
        `Synthetic Alpha ${marker}`,
        `alpha-${marker}@example.invalid`,
        firstBankId
      ).lastInsertRowid);
      const secondCustomerId = Number(addTestCustomer.run(
        `Synthetic Beta ${marker}`,
        `beta-${marker}@example.invalid`,
        secondBankId
      ).lastInsertRowid);

      const firstProvision = await provisionCustomerMemoryBank(db, {
        customerId: firstCustomerId,
        bankId: firstBankId,
      });
      const secondProvision = await provisionCustomerMemoryBank(db, {
        customerId: secondCustomerId,
        bankId: secondBankId,
      });
      expect(firstProvision).toMatchObject({ status: 'created', success: true, mode: 'cloud' });
      expect(secondProvision).toMatchObject({ status: 'created', success: true, mode: 'cloud' });

      const existingProvisioning = await provisionExistingCustomerBanks(db, { client });
      expect(existingProvisioning).toMatchObject({ checked: 2, created: 0, alreadyExists: 2, failed: 0 });
      expect(existingProvisioning.results.map((result) => result.status)).toEqual(['already_exists', 'already_exists']);

      const uniqueFact = `SupportMind synthetic isolation marker ${marker} belongs only to bank alpha.`;
      const retained = await retainCustomerMemory(db, {
        customerId: firstCustomerId,
        bankId: firstBankId,
        content: uniqueFact,
        context: 'Isolated integration-test data',
      });
      expect(retained).toMatchObject({ success: true, status: 'retained', mode: 'cloud' });

      const firstRecall = await recallCustomerMemories(db, {
        customerId: firstCustomerId,
        bankId: firstBankId,
        query: `Find synthetic marker ${marker}`,
      });
      expect(firstRecall.success).toBe(true);
      expect(firstRecall.memories.some((item) => item.text.includes(marker))).toBe(true);

      const reflection = await reflectCustomerMemories(db, {
        customerId: firstCustomerId,
        bankId: firstBankId,
        query: `Summarize the synthetic memory associated with marker ${marker}`,
      });
      expect(reflection.success).toBe(true);
      expect(reflection.text.trim().length).toBeGreaterThan(0);

      const secondRecall = await recallCustomerMemories(db, {
        customerId: secondCustomerId,
        bankId: secondBankId,
        query: `Find synthetic marker ${marker}`,
      });
      expect(secondRecall.success).toBe(true);
      expect(secondRecall.memories.some((item) => item.text.includes(marker))).toBe(false);

      const operationLogs = db.prepare(`
        SELECT customer_id, bank_id, operation, status, mode
        FROM memory_logs ORDER BY id
      `).all();
      expect(operationLogs).toEqual([
        { customer_id: firstCustomerId, bank_id: firstBankId, operation: 'retain', status: 'success', mode: 'cloud' },
        { customer_id: firstCustomerId, bank_id: firstBankId, operation: 'recall', status: 'success', mode: 'cloud' },
        { customer_id: firstCustomerId, bank_id: firstBankId, operation: 'reflect', status: 'success', mode: 'cloud' },
        { customer_id: secondCustomerId, bank_id: secondBankId, operation: 'recall', status: 'success', mode: 'cloud' },
      ]);

      console.info(JSON.stringify({
        firstBankId,
        secondBankId,
        retain: 'success',
        firstBankRecall: 'found',
        firstBankReflect: 'success',
        secondBankRecall: 'isolated',
      }));
    } finally {
      db.close();
    }
  }, 120_000);

  it('runs customer chat through Groq and Hindsight across a fresh backend instance', async () => {
    const config = getEnvConfig();
    if (config.hindsightMode !== 'cloud' || !config.hindsightApiKey || !config.groqApiKey) {
      throw new Error('This opt-in test requires configured Hindsight Cloud and Groq credentials.');
    }

    const urlValidation = validateApprovedHttpUrl(config.hindsightApiUrl);
    if (!urlValidation.ok) throw new Error(urlValidation.error);
    const client = new HindsightClient({ baseUrl: config.hindsightApiUrl, apiKey: config.hindsightApiKey });
    const marker = randomUUID();
    const bankIds: [string, string] = [
      `supportmind-chat-e2e-${marker}-customer-a`,
      `supportmind-chat-e2e-${marker}-customer-b`,
    ];
    for (const bankId of bankIds) {
      try {
        await client.getBankConfig(bankId);
        throw new Error('Generated Hindsight test bank ID already exists; refusing to reuse it.');
      } catch (err) {
        if (!(err instanceof HindsightError) || err.statusCode !== 404) throw new Error(sanitizeHindsightError(err));
      }
    }

    function createTestDb() {
      const db = new Database(':memory:');
      db.exec(SCHEMA_SQL);
      db.prepare("INSERT INTO app_settings (key, value) VALUES ('hindsight_mode', 'cloud')").run();
      const insert = db.prepare(`
        INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
        VALUES (?, 'Synthetic test', 'Test Contact', ?, ?)
      `);
      const firstCustomerId = Number(insert.run(
        `SupportMind Synthetic A ${marker}`,
        `chat-a-${marker}@example.invalid`,
        bankIds[0]
      ).lastInsertRowid);
      const secondCustomerId = Number(insert.run(
        `SupportMind Synthetic B ${marker}`,
        `chat-b-${marker}@example.invalid`,
        bankIds[1]
      ).lastInsertRowid);
      return { db, firstCustomerId, secondCustomerId };
    }

    const setup = createTestDb();
    let firstWorker: ChildProcess | undefined;
    let restartedWorker: ChildProcess | undefined;
    try {
      const firstProvision = await Promise.all(bankIds.map((bankId, index) =>
        provisionCustomerMemoryBank(setup.db, {
          customerId: index === 0 ? setup.firstCustomerId : setup.secondCustomerId,
          bankId,
        })
      ));
      expect(firstProvision.every((result) => result.success && result.status === 'created')).toBe(true);

      const first = await startAssistantBackend(bankIds);
      firstWorker = first.child;
      const firstConversation = await postAssistant(
        first.baseUrl,
        setup.firstCustomerId,
        'My laptop battery drains very quickly. I already tried reducing screen brightness, but the problem continues.'
      );
      expect(firstConversation.status).toBe(200);
      expect(firstConversation.body.mode).toBe('groq');
      expect(firstConversation.body.answer.trim().length).toBeGreaterThan(0);
      expect(firstConversation.body.memory).toMatchObject({
        mode: 'cloud',
        retrieval: { success: true, isDemo: false },
        retention: { attempted: true, retained: true, success: true, status: 'retained', mode: 'cloud' },
      });

      const retained = await recallCustomerMemories(setup.db, {
        customerId: setup.firstCustomerId,
        bankId: bankIds[0],
        query: 'laptop battery drains quickly reducing screen brightness',
      });
      expect(retained.success).toBe(true);
      expect(retained.memories.some((memory) => /battery/i.test(memory.text) && /brightness/i.test(memory.text))).toBe(true);

      await stopAssistantBackend(firstWorker);
      firstWorker = undefined;

      // Relaunch a separate Node process with a fresh DB and app to verify Cloud persistence across restart.
      const restarted = await startAssistantBackend(bankIds);
      restartedWorker = restarted.child;
      const secondConversation = await postAssistant(restarted.baseUrl, setup.firstCustomerId, 'I am back about my laptop.');
      expect(secondConversation.status).toBe(200);
      expect(secondConversation.body.mode).toBe('groq');
      expect(secondConversation.body.memory).toMatchObject({
        mode: 'cloud',
        retrieval: { success: true, isDemo: false },
      });
      expect(secondConversation.body.memory.retrieval.count).toBeGreaterThan(0);
      expect(secondConversation.body.sources.some((source: { type: string; label: string }) => source.type === 'memory' && /Hindsight/.test(source.label))).toBe(true);
      expect(secondConversation.body.answer).toMatch(/brightness/i);
      expect(secondConversation.body.memory.retention.status).toBe('skipped');

      const otherCustomerRecall = await recallCustomerMemories(setup.db, {
        customerId: setup.secondCustomerId,
        bankId: bankIds[1],
        query: 'laptop battery drains quickly reducing screen brightness',
      });
      expect(otherCustomerRecall.success).toBe(true);
      expect(otherCustomerRecall.memories.some((memory) => /battery/i.test(memory.text) && /brightness/i.test(memory.text))).toBe(false);

      const otherCustomerConversation = await postAssistant(restarted.baseUrl, setup.secondCustomerId, 'I am back about my laptop.');
      expect(otherCustomerConversation.status).toBe(200);
      expect(otherCustomerConversation.body.memory.retrieval.count).toBe(0);
      expect(otherCustomerConversation.body.sources.some((source: { type: string }) => source.type === 'memory')).toBe(false);

      const repeatedInformation = await postAssistant(
        restarted.baseUrl,
        setup.firstCustomerId,
        'My laptop battery drains very quickly. I already tried reducing screen brightness, but the problem continues.'
      );
      expect(repeatedInformation.status).toBe(200);
      expect(repeatedInformation.body.memory.retention.status).toBe('duplicate');

      console.info(JSON.stringify({
        firstChat: 'Groq response and Hindsight retain succeeded',
        restartChat: 'Hindsight memory recalled and included in Groq context',
        previousBrightnessAcknowledged: /brightness/i.test(secondConversation.body.answer),
        otherCustomerIsolation: 'passed',
        duplicateRetain: 'skipped',
      }));
    } finally {
      if (firstWorker) await stopAssistantBackend(firstWorker);
      if (restartedWorker) await stopAssistantBackend(restartedWorker);
      setup.db.close();
    }
  }, 180_000);
});
