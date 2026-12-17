import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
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
import {
  createSession,
  destroySession,
  passwordRecoveryConfigured,
  requestPasswordRecovery,
  resetPassword,
  requireAuth,
  requireAdmin,
  principalForGoogleEmail,
  validateCredentials,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const googleOAuthClient = new OAuth2Client();

function setSessionCookie(res: express.Response, sessionId: string): void {
  res.setHeader('Set-Cookie', `promise_session=${sessionId}; HttpOnly; Path=/; SameSite=Strict${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=${8 * 60 * 60}`);
}

export function createApp(db: Database.Database): express.Express {
  const app = express();

  app.disable('x-powered-by');
  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Serve public frontend files before applying API CORS restrictions. Module
  // assets can carry an Origin header even when loaded by this same page.
  const clientDist = path.resolve(__dirname, '../../client/dist');
  const hasClientDist = fs.existsSync(clientDist);
  if (hasClientDist) app.use(express.static(clientDist));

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
    const authEndpoint = req.path.startsWith('/auth/');
    const limit = authEndpoint
      ? (req.path.includes('password-recovery') ? 5 : 10)
      : aiBacked ? 30 : 300;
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
    const principal = validateCredentials(db, username, password);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const sessionId = createSession(principal);
    setSessionCookie(res, sessionId);
    res.json({ authenticated: true, role: principal });
  });
  app.get('/api/auth/google/config', (_req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503).json({ error: 'Google Sign-In is not configured for this workspace.' });
      return;
    }
    res.json({ clientId });
  });
  app.post('/api/auth/google', async (req, res) => {
    const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
    if (!credential || credential.length > 16_384) {
      res.status(400).json({ error: 'A valid Google ID token is required.' });
      return;
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503).json({ error: 'Google Sign-In is not configured for this workspace.' });
      return;
    }

    let ticket;
    try {
      ticket = await googleOAuthClient.verifyIdToken({ idToken: credential, audience: clientId });
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      console.warn(`[PROMISE] Google ID token verification failed (${errorName})`);
      res.status(401).json({ error: 'The Google ID token is invalid or expired.' });
      return;
    }

    const payload = ticket.getPayload();
    const audiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
    if (
      !payload ||
      (payload.iss !== 'accounts.google.com' && payload.iss !== 'https://accounts.google.com') ||
      !audiences.includes(clientId) ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 <= Date.now() ||
      payload.email_verified !== true ||
      typeof payload.email !== 'string'
    ) {
      res.status(401).json({ error: 'The Google ID token does not contain a valid verified identity.' });
      return;
    }

    const principal = principalForGoogleEmail(payload.email);
    if (!principal) {
      res.status(403).json({ error: 'This Google account is not authorized for this workspace.' });
      return;
    }

    const sessionId = createSession(principal);
    setSessionCookie(res, sessionId);
    res.json({ authenticated: true, role: principal });
  });
  app.post('/api/auth/password-recovery/request', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!passwordRecoveryConfigured()) {
      res.status(503).json({ error: 'Password recovery is not configured for this workspace. Contact your workspace administrator.' });
      return;
    }
    try {
      await requestPasswordRecovery(db, email);
      res.json({ message: 'If that address belongs to a configured workspace account, a reset link will be sent.' });
    } catch {
      res.status(503).json({ error: 'Unable to send a password reset email. Try again later or contact your workspace administrator.' });
    }
  });
  app.post('/api/auth/password-recovery/reset', (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 12 || password.length > 200) {
      res.status(400).json({ error: 'Use a password between 12 and 200 characters.' });
      return;
    }
    if (!token || token.length > 200 || !resetPassword(db, token, password)) {
      res.status(400).json({ error: 'This reset link is invalid or expired. Request a new one.' });
      return;
    }
    res.json({ message: 'Password updated. Sign in with your new password.' });
  });
  app.post('/api/auth/logout', (req, res) => {
    destroySession(req);
    res.setHeader('Set-Cookie', `promise_session=; HttpOnly; Path=/; SameSite=Strict${process.env.NODE_ENV === 'production' ? '; Secure' : ''}; Max-Age=0`);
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
  if (hasClientDist) {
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
