import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { getEnvConfig } from '../config.js';
import { SCHEMA_SQL } from './schema.js';

let dbInstance: Database.Database | null = null;

export function getDb(customPath?: string): Database.Database {
  if (dbInstance) return dbInstance;

  const dbPath = customPath || getEnvConfig().databasePath;
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  dbInstance = new Database(dbPath);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
  dbInstance.exec(SCHEMA_SQL);
  migrateSchema(dbInstance);
  return dbInstance;
}

function migrateSchema(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(commitments)').all() as Array<{ name: string }>;
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('source_type')) {
    db.exec("ALTER TABLE commitments ADD COLUMN source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'ai', 'demo'))");
  }
  if (!names.has('review_status')) {
    db.exec("ALTER TABLE commitments ADD COLUMN review_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (review_status IN ('confirmed', 'suggested'))");
  }
  if (!names.has('confidence')) {
    db.exec('ALTER TABLE commitments ADD COLUMN confidence REAL');
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_commitments_generated ON commitments(interaction_id, title) WHERE source_type = 'ai'");
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function resetDbInstanceForTest(dbPath = ':memory:'): Database.Database {
  closeDb();
  return getDb(dbPath);
}
