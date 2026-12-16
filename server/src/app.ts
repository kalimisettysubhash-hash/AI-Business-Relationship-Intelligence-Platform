import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type Database from 'better-sqlite3';
import { createDashboardRouter } from './routes/dashboard.js';
import { createCustomersRouter } from './routes/customers.js';
import { createInteractionsRouter } from './routes/interactions.js';
import { createCommitmentsRouter } from './routes/commitments.js';
import { createBriefingsRouter } from './routes/briefings.js';
import { createInsightsRouter } from './routes/insights.js';
import { createMemoryRouter } from './routes/memory.js';
import { createAssistantRouter } from './routes/assistant.js';
import { createSettingsRouter } from './routes/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db: Database.Database): express.Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'PROMISE API', timestamp: new Date().toISOString() });
  });

  app.use('/api/dashboard', createDashboardRouter(db));
  app.use('/api/customers', createCustomersRouter(db));
  app.use('/api/interactions', createInteractionsRouter(db));
  app.use('/api/commitments', createCommitmentsRouter(db));
  app.use('/api/briefings', createBriefingsRouter(db));
  app.use('/api/insights', createInsightsRouter(db));
  app.use('/api/memory', createMemoryRouter(db));
  app.use('/api/assistant', createAssistantRouter(db));
  app.use('/api/settings', createSettingsRouter(db));

  // Serve built client in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
