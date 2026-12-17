import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      auth?: { principal: 'admin' | 'member'; sessionId?: string };
    }
  }
}

const sessions = new Map<string, { principal: 'admin' | 'member'; createdAt: number }>();

type Principal = 'admin' | 'member';

function configuredAccount(principal: Principal): { username: string; password: string; email: string } {
  const prefix = principal === 'admin' ? 'PROMISE_ADMIN' : 'PROMISE_MEMBER';
  return {
    username: process.env[`${prefix}_USERNAME`]?.trim() || '',
    password: process.env[`${prefix}_PASSWORD`] || '',
    email: process.env[`${prefix}_EMAIL`]?.trim().toLowerCase() || '',
  };
}

function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): { salt: string; hash: string } {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
}

export function createSession(principal: 'admin' | 'member'): string {
  const id = crypto.randomBytes(32).toString('hex');
  sessions.set(id, { principal, createdAt: Date.now() });
  return id;
}

export function destroySession(req: Request): void {
  const id = readSessionId(req);
  if (id) sessions.delete(id);
}

function destroyPrincipalSessions(principal: Principal): void {
  for (const [id, session] of sessions) {
    if (session.principal === principal) sessions.delete(id);
  }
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

export function validateCredentials(db: Database.Database, username: string, password: string): Principal | null {
  for (const principal of ['admin', 'member'] as const) {
    const account = configuredAccount(principal);
    if (!account.username || username !== account.username) continue;
    const override = db.prepare('SELECT salt, password_hash FROM auth_password_overrides WHERE principal = ?').get(principal) as
      | { salt: string; password_hash: string }
      | undefined;
    if (override) {
      const candidate = crypto.scryptSync(password, override.salt, 64);
      const expected = Buffer.from(override.password_hash, 'hex');
      if (expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate)) return principal;
      continue;
    }
    if (account.password && password === account.password) return principal;
  }

  if (process.env.NODE_ENV !== 'production') {
    if (username === 'demo' && password === 'demo') return 'admin';
  }
  return null;
}

export function principalForGoogleEmail(email: string): Principal | null {
  const normalizedEmail = email.trim().toLowerCase();
  for (const principal of ['admin', 'member'] as const) {
    const configuredEmail = configuredAccount(principal).email;
    if (configuredEmail && configuredEmail === normalizedEmail) return principal;
  }
  return null;
}

export function passwordRecoveryConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
    process.env.SUPPORTMIND_FROM_EMAIL?.trim() &&
    process.env.SUPPORTMIND_PUBLIC_URL?.trim()
  );
}

export async function requestPasswordRecovery(db: Database.Database, email: string): Promise<void> {
  if (!passwordRecoveryConfigured()) throw new Error('Password recovery is not configured for this workspace. Contact your workspace administrator.');

  const baseUrl = new URL(process.env.SUPPORTMIND_PUBLIC_URL!);
  if (process.env.NODE_ENV === 'production' && baseUrl.protocol !== 'https:') {
    throw new Error('Password recovery requires SUPPORTMIND_PUBLIC_URL to use HTTPS.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const principal = (['admin', 'member'] as const).find((candidate) => {
    const account = configuredAccount(candidate);
    return account.username && account.email && account.email === normalizedEmail;
  });
  if (!principal) return;

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare('UPDATE password_reset_tokens SET used_at = datetime(\'now\') WHERE principal = ? AND used_at IS NULL').run(principal);
  db.prepare('INSERT INTO password_reset_tokens (token_hash, principal, expires_at) VALUES (?, ?, ?)').run(tokenHash, principal, expiresAt);

  const resetUrl = new URL('/reset-password', baseUrl);
  resetUrl.searchParams.set('token', token);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.SUPPORTMIND_FROM_EMAIL!.trim(),
        to: [normalizedEmail],
        subject: 'Reset your SupportMind AI password',
        text: `Use this one-time link to reset your SupportMind AI password. It expires in 30 minutes: ${resetUrl.toString()}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('Email delivery failed');
  } catch {
    db.prepare('UPDATE password_reset_tokens SET used_at = datetime(\'now\') WHERE token_hash = ?').run(tokenHash);
    throw new Error('Unable to send the password reset email. Try again later or contact your workspace administrator.');
  }
}

export function resetPassword(db: Database.Database, token: string, password: string): boolean {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = new Date().toISOString();
  const reset = db.prepare(`
    SELECT principal FROM password_reset_tokens
    WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
  `).get(tokenHash, now) as { principal: Principal } | undefined;
  if (!reset) return false;

  const passwordHash = hashPassword(password);
  const applyReset = db.transaction(() => {
    const consume = db.prepare(`
      UPDATE password_reset_tokens SET used_at = datetime('now')
      WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
    `).run(tokenHash, now);
    if (consume.changes !== 1) return false;
    db.prepare(`
      INSERT INTO auth_password_overrides (principal, salt, password_hash, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(principal) DO UPDATE SET
        salt = excluded.salt,
        password_hash = excluded.password_hash,
        updated_at = datetime('now')
    `).run(reset.principal, passwordHash.salt, passwordHash.hash);
    db.prepare(`UPDATE password_reset_tokens SET used_at = datetime('now') WHERE principal = ? AND used_at IS NULL`).run(reset.principal);
    return true;
  });
  const changed = applyReset();
  if (changed) destroyPrincipalSessions(reset.principal);
  return changed;
}
