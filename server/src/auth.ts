import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      auth?: { principal: 'admin' | 'member'; sessionId?: string };
    }
  }
}

const sessions = new Map<string, { principal: 'admin' | 'member'; createdAt: number }>();

export function createSession(principal: 'admin' | 'member'): string {
  const id = crypto.randomBytes(32).toString('hex');
  sessions.set(id, { principal, createdAt: Date.now() });
  return id;
}

export function destroySession(req: Request): void {
  const id = readSessionId(req);
  if (id) sessions.delete(id);
}

function readSessionId(req: Request): string | undefined {
  const cookie = req.headers.cookie;
  if (!cookie) return undefined;
  const match = cookie.split(';').map((v) => v.trim()).find((v) => v.startsWith('promise_session='));
  return match?.slice('promise_session='.length);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const bearer = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const apiToken = process.env.API_AUTH_TOKEN?.trim();
  const adminToken = process.env.API_ADMIN_TOKEN?.trim();

  if (bearer && adminToken && bearer.length === adminToken.length && crypto.timingSafeEqual(Buffer.from(bearer), Buffer.from(adminToken))) {
    req.auth = { principal: 'admin' };
    next();
    return;
  }
  if (bearer && apiToken && bearer.length === apiToken.length && crypto.timingSafeEqual(Buffer.from(bearer), Buffer.from(apiToken))) {
    req.auth = { principal: 'member' };
    next();
    return;
  }

  const sessionId = readSessionId(req);
  if (sessionId) {
    const session = sessions.get(sessionId);
    if (session && Date.now() - session.createdAt < 8 * 60 * 60 * 1000) {
      req.auth = { principal: session.principal, sessionId };
      next();
      return;
    }
    if (session) sessions.delete(sessionId);
  }

  res.status(401).json({ error: 'Authentication required' });
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (process.env.NODE_ENV !== 'production' && process.env.AUTH_ENABLED !== 'true') {
    next();
    return;
  }
  if (req.auth?.principal !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required' });
    return;
  }
  next();
}

export function validateCredentials(username: string, password: string): 'admin' | 'member' | null {
  const adminUser = process.env.PROMISE_ADMIN_USERNAME?.trim();
  const adminPassword = process.env.PROMISE_ADMIN_PASSWORD?.trim();
  const memberUser = process.env.PROMISE_MEMBER_USERNAME?.trim();
  const memberPassword = process.env.PROMISE_MEMBER_PASSWORD?.trim();

  if (adminUser && adminPassword && username === adminUser && password === adminPassword) return 'admin';
  if (memberUser && memberPassword && username === memberUser && password === memberPassword) return 'member';

  if (process.env.NODE_ENV !== 'production') {
    if (username === 'demo' && password === 'demo') return 'admin';
  }
  return null;
}
