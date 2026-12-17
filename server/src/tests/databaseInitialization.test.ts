import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, getDb, resetDbInstanceForTest } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';

describe('SQLite initialization on an empty filesystem', () => {
  let tempRoot = '';

  beforeEach(() => {
    tempRoot = mkdtempSync(path.join(os.tmpdir(), 'supportmind-sqlite-init-'));
  });

  afterEach(() => {
    closeDb();
    const expectedParent = `${path.join(os.tmpdir(), 'supportmind-sqlite-init-')}${path.sep}`;
    if (tempRoot.startsWith(expectedParent)) {
      rmSync(tempRoot, { recursive: true, force: true });
    }
    tempRoot = '';
  });

  it('creates a missing database, applies the current schema, and seeds only once without overwriting data', () => {
    const databasePath = path.join(tempRoot, 'nested', 'promise.db');
    expect(existsSync(path.dirname(databasePath))).toBe(false);

    const db = resetDbInstanceForTest(databasePath);
    expect(existsSync(databasePath)).toBe(true);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'customers'").get()).toEqual({ name: 'customers' });
    const commitmentColumns = new Set((db.prepare('PRAGMA table_info(commitments)').all() as Array<{ name: string }>).map(({ name }) => name));
    for (const column of ['source_type', 'review_status', 'confidence']) {
      expect(commitmentColumns.has(column)).toBe(true);
    }
    expect(db.prepare('SELECT COUNT(*) AS count FROM customers').get()).toEqual({ count: 0 });

    expect(seedDatabase(db, false).seeded).toBe(true);
    expect(db.prepare('SELECT COUNT(*) AS count FROM customers').get()).toEqual({ count: 5 });

    db.prepare("UPDATE customers SET summary_notes = 'initialization preservation marker' WHERE company_name = 'Acme Technologies'").run();
    closeDb();

    const reopened = getDb(databasePath);
    expect(seedDatabase(reopened, false)).toEqual({ seeded: false, message: 'Database already contains data.' });
    expect(reopened.prepare('SELECT COUNT(*) AS count FROM customers').get()).toEqual({ count: 5 });
    expect(reopened.prepare("SELECT summary_notes FROM customers WHERE company_name = 'Acme Technologies'").get())
      .toEqual({ summary_notes: 'initialization preservation marker' });
  });

  it.each([
    ['Groq API key', 'GROQ_API_KEY', 'Production requires GROQ_API_KEY'],
    ['Hindsight API key', 'HINDSIGHT_API_KEY', 'Production requires HINDSIGHT_MODE=cloud and HINDSIGHT_API_KEY'],
    ['admin username', 'PROMISE_ADMIN_USERNAME', 'Production requires PROMISE_ADMIN_USERNAME and PROMISE_ADMIN_PASSWORD for browser sign-in'],
    ['admin password', 'PROMISE_ADMIN_PASSWORD', 'Production requires PROMISE_ADMIN_USERNAME and PROMISE_ADMIN_PASSWORD for browser sign-in'],
    ['CORS origins', 'CORS_ORIGINS', 'Production requires CORS_ORIGINS'],
  ] as const)('fails before touching SQLite when production is missing %s', (label, missingVariable, expectedError) => {
    const databasePath = path.join(tempRoot, `${missingVariable.toLowerCase()}.db`);
    const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '0',
      GROQ_API_KEY: 'startup-test-groq-placeholder',
      HINDSIGHT_MODE: 'cloud',
      HINDSIGHT_API_KEY: 'startup-test-hindsight-placeholder',
      PROMISE_ADMIN_USERNAME: 'startup-test-admin',
      PROMISE_ADMIN_PASSWORD: 'startup-test-password',
      CORS_ORIGINS: 'https://supportmind.example',
      DATABASE_PATH: databasePath,
    };
    env[missingVariable] = '';
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
      cwd: serverRoot,
      encoding: 'utf8',
      timeout: 15000,
      env,
    });

    expect(result.error, label).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain(expectedError);
    expect(existsSync(databasePath)).toBe(false);
  });
});
