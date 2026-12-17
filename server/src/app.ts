import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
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
import { createSession, destroySession, requireAuth, requireAdmin, validateCredentials } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db: Database.Database): express.Express {
  const app = express();

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(cors({
    origin(origin, callback) {
      const developmentOrigin =
        process.env.NODE_ENV !== 'production' &&
        (origin === 'http://localhost:5173' ||
          origin === 'http://localhost:5174' ||
          origin === 'http://localhost:5175');
      if (!origin || developmentOrigin || configuredOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  }));
  app.use(express.json({ limit: '2mb' }));

  const requestWindows = new Map<string, { count: number; resetAt: number }>();
  app.use('/api', (req, res, next) => {
    if (!req.method || ['OPTIONS'].includes(req.method)) return next();
    const key = `${req.ip}:${req.path}`;
    const aiBacked = /\/(interactions|briefings|assistant|memory)\//.test(req.path);
    const limit = aiBacked ? 30 : 300;
    const now = Date.now();
    const window = requestWindows.get(key);
    if (!window || now >= window.resetAt) {
      requestWindows.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
      next();
      return;
    }
    window.count += 1;
    if (window.count > limit) {
      res.setHeader('Retry-After', String(Math.ceil((window.resetAt - now) / 1000)));
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    next();
  });

  app.use((req, res, next) => {
    const requestId = String(req.headers['x-request-id'] || crypto.randomBytes(8).toString('hex'));
    res.setHeader('X-Request-ID', requestId);
    const started = Date.now();
    res.on('finish', () => {
      const line = `[PROMISE] ${requestId} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`;
      if (res.statusCode >= 500) console.error(line);
      else console.log(line);
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'PROMISE API', timestamp: new Date().toISOString() });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const principal = validateCredentials(username, password);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const sessionId = createSession(principal);
    res.setHeader('Set-Cookie', `promise_session=${sessionId}; HttpOnly; Path=/; SameSite=Strict${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=${8 * 60 * 60}`);
    res.json({ authenticated: true, role: principal });
  });
  app.post('/api/auth/logout', (req, res) => {
    destroySession(req);
    res.setHeader('Set-Cookie', 'promise_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0');
    res.json({ authenticated: false });
  });

  const authenticationEnabled =
    process.env.NODE_ENV === 'production' || process.env.AUTH_ENABLED === 'true';
  if (authenticationEnabled) {
    app.use('/api', requireAuth);
  }

  app.get('/api/auth/session', (req, res) => {
    res.json({ authenticated: true, role: req.auth?.principal || 'admin' });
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

  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof Error && err.message === 'Origin not allowed') {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    next(err);
  });

  return app;
}
