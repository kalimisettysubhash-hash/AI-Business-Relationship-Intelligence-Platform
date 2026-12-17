import Database from 'better-sqlite3';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.js';
import { SCHEMA_SQL } from '../db/schema.js';

const firstBankId = process.env.SUPPORTMIND_E2E_BANK_A;
const secondBankId = process.env.SUPPORTMIND_E2E_BANK_B;
if (!firstBankId || !secondBankId) throw new Error('Synthetic Hindsight bank IDs are required.');

const db = new Database(':memory:');
db.exec(SCHEMA_SQL);
db.prepare("INSERT INTO app_settings (key, value) VALUES ('hindsight_mode', 'cloud')").run();
const insertCustomer = db.prepare(`
  INSERT INTO customers (company_name, industry, contact_person, email, hindsight_bank_id)
  VALUES (?, 'Synthetic test', 'Test Contact', ?, ?)
`);
insertCustomer.run('SupportMind Synthetic A', 'chat-a@example.invalid', firstBankId);
insertCustomer.run('SupportMind Synthetic B', 'chat-b@example.invalid', secondBankId);

const server = createApp(db).listen(0, '127.0.0.1', () => {
  const address = server.address() as AddressInfo;
  process.send?.({ type: 'ready', port: address.port });
});

process.on('message', (message: { type?: string } | null) => {
  if (message?.type !== 'shutdown') return;
  server.close(() => {
    db.close();
    process.exit(0);
  });
});
