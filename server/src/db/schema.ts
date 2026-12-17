export const HINDSIGHT_BANK_PROVISIONING_LOGS_SQL = `
CREATE TABLE IF NOT EXISTS hindsight_bank_provisioning_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  bank_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation = 'provision'),
  status TEXT NOT NULL CHECK (status IN ('created', 'already_exists', 'dry_run', 'failed', 'demo')),
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  mode TEXT NOT NULL CHECK (mode IN ('cloud', 'local', 'demo')),
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'Account Executive',
  avatar_initials TEXT NOT NULL DEFAULT 'AR',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT NOT NULL,
  industry TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  company_size TEXT NOT NULL DEFAULT 'Mid-Market',
  relationship_owner TEXT NOT NULL DEFAULT 'Alex Rivera',
  relationship_status TEXT NOT NULL DEFAULT 'active' CHECK (relationship_status IN ('active', 'at_risk', 'prospect', 'expanding', 'inactive')),
  health_score INTEGER NOT NULL DEFAULT 75 CHECK (health_score >= 0 AND health_score <= 100),
  last_interaction_at TEXT,
  next_follow_up_at TEXT,
  hindsight_bank_id TEXT NOT NULL,
  summary_notes TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

${HINDSIGHT_BANK_PROVISIONING_LOGS_SQL}

CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('meeting', 'call', 'email', 'negotiation', 'follow_up', 'other')),
  interaction_date TEXT NOT NULL,
  participants TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  raw_notes TEXT NOT NULL,
  requirements_text TEXT NOT NULL DEFAULT '',
  objections_text TEXT NOT NULL DEFAULT '',
  pricing_text TEXT NOT NULL DEFAULT '',
  decisions_text TEXT NOT NULL DEFAULT '',
  promises_text TEXT NOT NULL DEFAULT '',
  next_steps_text TEXT NOT NULL DEFAULT '',
  ai_summary TEXT NOT NULL DEFAULT '',
  ai_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending', 'processed', 'failed', 'demo')),
  hindsight_status TEXT NOT NULL DEFAULT 'pending' CHECK (hindsight_status IN ('pending', 'retained', 'failed', 'demo')),
  ai_error TEXT,
  hindsight_error TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS extracted_facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  interaction_id INTEGER NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('fact', 'preference', 'requirement', 'objection', 'pricing', 'decision', 'follow_up')),
  content TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('ai', 'manual', 'demo')),
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commitments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  interaction_id INTEGER REFERENCES interactions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  responsible_person TEXT NOT NULL,
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'overdue', 'cancelled')),
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'ai', 'demo')),
  review_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (review_status IN ('confirmed', 'suggested')),
  confidence REAL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS briefings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  objective TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL,
  hindsight_used INTEGER NOT NULL DEFAULT 0,
  llm_mode TEXT NOT NULL DEFAULT 'demo' CHECK (llm_mode IN ('groq', 'demo')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS insights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
  insight_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  why_it_matters TEXT NOT NULL,
  source_evidence TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  evidence_type TEXT NOT NULL DEFAULT 'data_backed' CHECK (evidence_type IN ('data_backed', 'ai_suggestion')),
  dismissed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS memory_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  interaction_id INTEGER REFERENCES interactions(id) ON DELETE SET NULL,
  operation TEXT NOT NULL CHECK (operation IN ('retain', 'recall', 'reflect')),
  bank_id TEXT NOT NULL,
  query_or_summary TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'demo')),
  mode TEXT NOT NULL CHECK (mode IN ('cloud', 'local', 'demo')),
  details TEXT NOT NULL DEFAULT '',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS demo_memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  interaction_id INTEGER REFERENCES interactions(id) ON DELETE SET NULL,
  bank_id TEXT NOT NULL,
  memory_type TEXT NOT NULL DEFAULT 'experience',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS processing_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_type TEXT NOT NULL CHECK (job_type IN ('interaction_ai', 'hindsight_retain')),
  interaction_id INTEGER REFERENCES interactions(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  idempotency_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'dead_letter')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_retry_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS idempotency_records (
  key TEXT PRIMARY KEY,
  route TEXT NOT NULL,
  response_status INTEGER,
  response_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_password_overrides (
  principal TEXT PRIMARY KEY CHECK (principal IN ('admin', 'member')),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  principal TEXT NOT NULL CHECK (principal IN ('admin', 'member')),
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_interactions_customer ON interactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_commitments_customer ON commitments(customer_id);
CREATE INDEX IF NOT EXISTS idx_commitments_status ON commitments(status);
CREATE INDEX IF NOT EXISTS idx_extracted_facts_customer ON extracted_facts(customer_id);
CREATE INDEX IF NOT EXISTS idx_memory_logs_customer ON memory_logs(customer_id);
CREATE INDEX IF NOT EXISTS idx_demo_memories_customer ON demo_memories(customer_id);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_status ON processing_jobs(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_interaction ON processing_jobs(interaction_id);
`;
