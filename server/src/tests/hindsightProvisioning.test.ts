import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HindsightError } from '@vectorize-io/hindsight-client';
import { SCHEMA_SQL } from '../db/schema.js';
import {
  provisionCustomerMemoryBank,
  provisionExistingCustomerBanks,
  recallCustomerMemories,
  reflectCustomerMemories,
  retainCustomerMemory,
  sanitizeHindsightError,
  type BankProvisioningClient,
} from '../services/hindsightService.js';

describe('Hindsight bank provisioning', () => {
  let db: Database.Database;

  beforeEach(() => {
    vi.stubEnv('HINDSIGHT_MODE', 'cloud');
    vi.stubEnv('HINDSIGHT_API_KEY', 'unit-test-key');
    vi.stubEnv('HINDSIGHT_API_URL', 'https://hindsight.test.invalid');
    db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    db.prepare("INSERT INTO app_settings (key, value) VALUES ('hindsight_mode', 'cloud')").run();
  });

  afterEach(() => {
    db.close();
    vi.unstubAllEnvs();
  });

  it('creates only missing customer banks and leaves stored memories untouched', async () => {
    const existingId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Existing Co', 'Technology', 'Test Contact', 'existing@example.test', 'customer-existing')
    `).run().lastInsertRowid);
    const missingId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Missing Co', 'Technology', 'Test Contact', 'missing@example.test', 'customer-missing')
    `).run().lastInsertRowid);
    db.prepare(`
      INSERT INTO demo_memories (customer_id, bank_id, memory_type, content)
      VALUES (?, 'customer-existing', 'fact', 'Keep this memory unchanged')
    `).run(existingId);

    const createdBanks = new Set<string>();
    const client: BankProvisioningClient = {
      getBankConfig: vi.fn(async (bankId: string) => {
        if (bankId === 'customer-existing' || createdBanks.has(bankId)) return { bank_id: bankId };
        throw new HindsightError('getBankConfig failed: bank not found', 404);
      }),
      createBank: vi.fn(async (bankId: string) => {
        createdBanks.add(bankId);
        return { bank_id: bankId };
      }),
    };

    const result = await provisionExistingCustomerBanks(db, { client });

    expect(result).toMatchObject({ checked: 2, created: 1, alreadyExists: 1, failed: 0 });
    expect(result.results.map((item) => item.status)).toEqual(['already_exists', 'created']);
    expect(client.createBank).toHaveBeenCalledTimes(1);
    expect(client.createBank).toHaveBeenCalledWith('customer-missing');
    expect(db.prepare('SELECT content FROM demo_memories WHERE customer_id = ?').get(existingId))
      .toEqual({ content: 'Keep this memory unchanged' });
    expect(db.prepare('SELECT COUNT(*) AS count FROM demo_memories WHERE customer_id = ?').get(missingId))
      .toEqual({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM hindsight_bank_provisioning_logs').get())
      .toEqual({ count: 2 });
  });

  it('does not create banks during a dry run', async () => {
    const customerId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Preview Co', 'Technology', 'Test Contact', 'preview@example.test', 'customer-preview')
    `).run().lastInsertRowid);
    const client: BankProvisioningClient = {
      getBankConfig: vi.fn(async () => {
        throw new HindsightError('getBankConfig failed: bank not found', 404);
      }),
      createBank: vi.fn(async (bankId: string) => ({ bank_id: bankId })),
    };

    const result = await provisionCustomerMemoryBank(
      db,
      { customerId, bankId: 'customer-preview' },
      { client, dryRun: true }
    );

    expect(result).toMatchObject({ status: 'dry_run', success: false });
    expect(client.createBank).not.toHaveBeenCalled();
  });

  it('does not create a bank when the bank check fails for a reason other than not found', async () => {
    const customerId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Error Co', 'Technology', 'Test Contact', 'error@example.test', 'customer-error')
    `).run().lastInsertRowid);
    const client: BankProvisioningClient = {
      getBankConfig: vi.fn(async () => {
        throw new HindsightError('getBankConfig failed: unauthorized', 401);
      }),
      createBank: vi.fn(async (bankId: string) => ({ bank_id: bankId })),
    };

    const result = await provisionCustomerMemoryBank(
      db,
      { customerId, bankId: 'customer-error' },
      { client }
    );

    expect(result).toMatchObject({ status: 'failed', success: false });
    expect(client.createBank).not.toHaveBeenCalled();
    expect(db.prepare('SELECT status, success FROM hindsight_bank_provisioning_logs').get())
      .toEqual({ status: 'failed', success: 0 });
  });

  it('marks demo mode as not provisioned and redacts credential-like error details', async () => {
    db.prepare("UPDATE app_settings SET value = 'demo' WHERE key = 'hindsight_mode'").run();
    const customerId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Demo Co', 'Technology', 'Test Contact', 'demo@example.test', 'customer-demo')
    `).run().lastInsertRowid);
    const client: BankProvisioningClient = {
      getBankConfig: vi.fn(async () => ({})),
      createBank: vi.fn(async (bankId: string) => ({ bank_id: bankId })),
    };

    const result = await provisionCustomerMemoryBank(
      db,
      { customerId, bankId: 'customer-demo' },
      { client }
    );

    expect(result).toMatchObject({ mode: 'demo', status: 'demo', success: false });
    expect(client.getBankConfig).not.toHaveBeenCalled();
    expect(client.createBank).not.toHaveBeenCalled();
    expect(sanitizeHindsightError(new Error('Request failed: Bearer secret-value api_key=other-secret')))
      .not.toContain('secret');
  });

  it('keeps explicitly configured cloud operations failed when the API key is missing', async () => {
    vi.stubEnv('HINDSIGHT_API_KEY', '');
    const customerId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Cloud Error Co', 'Technology', 'Test Contact', 'cloud-error@example.test', 'customer-cloud-error')
    `).run().lastInsertRowid);

    const result = await retainCustomerMemory(db, {
      customerId,
      bankId: 'customer-cloud-error',
      content: 'Synthetic fact that must not be stored in demo mode.',
    });

    expect(result).toMatchObject({
      success: false,
      status: 'failed',
      mode: 'cloud',
      error: 'HINDSIGHT_API_KEY is required when Hindsight mode is cloud.',
    });
    expect(db.prepare('SELECT COUNT(*) AS count FROM demo_memories').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT status, mode FROM memory_logs').get())
      .toEqual({ status: 'failed', mode: 'cloud' });
  });

  it('rejects retain, recall, reflect, and provisioning when a customer is paired with another bank', async () => {
    const customerAId = Number(db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Synthetic A', 'Technology', 'Test Contact', 'a@example.test', 'bank-a')
    `).run().lastInsertRowid);
    db.prepare(`
      INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
      VALUES ('Synthetic B', 'Technology', 'Test Contact', 'b@example.test', 'bank-b')
    `).run();
    const client: BankProvisioningClient = {
      getBankConfig: vi.fn(async () => ({ bank_id: 'bank-b' })),
      createBank: vi.fn(async () => ({ bank_id: 'bank-b' })),
    };

    const retain = await retainCustomerMemory(db, {
      customerId: customerAId,
      bankId: 'bank-b',
      content: 'Synthetic private fact for customer A.',
    });
    const recall = await recallCustomerMemories(db, {
      customerId: customerAId,
      bankId: 'bank-b',
      query: 'Synthetic private fact',
    });
    const reflect = await reflectCustomerMemories(db, {
      customerId: customerAId,
      bankId: 'bank-b',
      query: 'Reflect on synthetic private fact',
    });
    const provision = await provisionCustomerMemoryBank(
      db,
      { customerId: customerAId, bankId: 'bank-b' },
      { client }
    );

    expect([retain.success, recall.success, reflect.success, provision.success]).toEqual([false, false, false, false]);
    expect(client.getBankConfig).not.toHaveBeenCalled();
    expect(client.createBank).not.toHaveBeenCalled();
    expect(db.prepare('SELECT COUNT(*) AS count FROM demo_memories').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT query_or_summary, status FROM memory_logs ORDER BY id').all())
      .toEqual(Array.from({ length: 3 }, () => ({ query_or_summary: '[content redacted]', status: 'failed' })));
  });
});
