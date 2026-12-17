import { getEnvConfig } from './config.js';
import { getDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

const config = getEnvConfig();
if (config.nodeEnv === 'production') {
  if (!config.groqApiKey) {
    throw new Error('Production requires GROQ_API_KEY');
  }
  if (config.hindsightMode !== 'cloud' || !config.hindsightApiKey) {
    throw new Error('Production requires HINDSIGHT_MODE=cloud and HINDSIGHT_API_KEY');
  }
  const hasSessionAdmin = Boolean(process.env.PROMISE_ADMIN_USERNAME?.trim() && process.env.PROMISE_ADMIN_PASSWORD?.trim());
  if (!hasSessionAdmin) {
    throw new Error('Production requires PROMISE_ADMIN_USERNAME and PROMISE_ADMIN_PASSWORD for browser sign-in');
  }
  if (!(process.env.CORS_ORIGINS || '').trim()) {
    throw new Error('Production requires CORS_ORIGINS');
  }
}
if (process.env.SUPPORTMIND_SQLITE_EPHEMERAL === 'true') {
  console.warn(
    '[PROMISE] SQLite is on ephemeral Render Free storage. CRM records may be lost on restart, spin-down, or redeploy; Hindsight Cloud memories are stored separately, but lost customer-to-bank mappings can make them inaccessible.'
  );
}
const db = getDb(config.databasePath);
const seedResult = seedDatabase(db, false);
if (seedResult.seeded) {
  console.log(`[PROMISE] ${seedResult.message}`);
}

const app = createApp(db);

app.listen(config.port, () => {
  console.log(`[PROMISE] Server listening on http://localhost:${config.port}`);
  console.log(`[PROMISE] Hindsight mode: ${config.hindsightMode} (${config.hindsightApiUrl})`);
  console.log(`[PROMISE] LLM mode: ${config.groqApiKey ? `Groq (${config.groqModel})` : 'Demo Mode (no GROQ_API_KEY)'}`);
});
