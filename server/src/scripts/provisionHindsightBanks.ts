import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HINDSIGHT_BANK_PROVISIONING_LOGS_SQL } from '../db/schema.js';
import { provisionExistingCustomerBanks } from '../services/hindsightService.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(scriptDirectory, '../..');
const databasePath = path.join(serverDirectory, 'data', 'promise.db');
const args = new Set<string>(process.argv.slice(2));

if ([...args].some((arg) => !['--apply', '--dry-run'].includes(arg)) || (args.has('--apply') && args.has('--dry-run'))) {
  throw new Error('Use no options or --dry-run to preview, and --apply to provision missing banks.');
}

const dryRun = !args.has('--apply');
const db = new Database(databasePath);

try {
  db.exec(HINDSIGHT_BANK_PROVISIONING_LOGS_SQL);
  const summary = await provisionExistingCustomerBanks(db, { dryRun });
  console.log(JSON.stringify({
    database: databasePath,
    mode: dryRun ? 'dry-run' : 'apply',
    checked: summary.checked,
    created: summary.created,
    alreadyExists: summary.alreadyExists,
    dryRun: summary.dryRun,
    failed: summary.failed,
    results: summary.results,
  }, null, 2));
  if (summary.failed > 0) process.exitCode = 1;
} finally {
  db.close();
}
