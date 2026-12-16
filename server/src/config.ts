import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../.env');
const serverEnvPath = path.resolve(__dirname, '../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config({ path: serverEnvPath });

export interface RuntimeConfig {
  port: number;
  nodeEnv: string;
  databasePath: string;
  groqApiKey: string;
  groqModel: string;
  hindsightMode: 'cloud' | 'local' | 'demo';
  hindsightApiUrl: string;
  hindsightApiKey: string;
  hindsightBankPrefix: string;
}

export function getEnvConfig(): RuntimeConfig {
  const hindsightApiKey = (process.env.HINDSIGHT_API_KEY || '').trim();
  const hindsightApiUrl = (process.env.HINDSIGHT_API_URL || 'https://api.hindsight.vectorize.io').trim();
  const explicitMode = (process.env.HINDSIGHT_MODE || '').trim().toLowerCase();

  let hindsightMode: 'cloud' | 'local' | 'demo' = 'demo';
  if (explicitMode === 'cloud' && hindsightApiKey) {
    hindsightMode = 'cloud';
  } else if (explicitMode === 'local' && hindsightApiUrl) {
    hindsightMode = 'local';
  } else if (hindsightApiKey) {
    hindsightMode = 'cloud';
  } else if (explicitMode === 'local') {
    hindsightMode = 'local';
  }

  return {
    port: Number(process.env.PORT || 3001),
    nodeEnv: process.env.NODE_ENV || 'development',
    databasePath: process.env.DATABASE_PATH || path.resolve(__dirname, '../data/promise.db'),
    groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
    groqModel: (process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim(),
    hindsightMode,
    hindsightApiUrl: hindsightApiUrl.replace(/\/+$/, ''),
    hindsightApiKey,
    hindsightBankPrefix: (process.env.HINDSIGHT_BANK_PREFIX || 'promise-customer').trim(),
  };
}
