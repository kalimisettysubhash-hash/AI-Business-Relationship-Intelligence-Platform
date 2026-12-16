import { getEnvConfig } from './config.js';
import { getDb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';

const config = getEnvConfig();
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
