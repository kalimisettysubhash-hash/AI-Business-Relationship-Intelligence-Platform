import Database from 'better-sqlite3';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { SCHEMA_SQL } from '../db/schema.js';

const verifyIdTokenMock = vi.hoisted(() => vi.fn());

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = verifyIdTokenMock;
  },
}));

describe('Google Sign-In', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  function setVerifiedIdentity(
    email: string,
    overrides: Partial<{
      iss: string;
      aud: string;
      exp: number;
      email_verified: boolean;
    }> = {},
  ): void {
    verifyIdTokenMock.mockResolvedValue({
      getPayload: () => ({
        iss: 'https://accounts.google.com',
        aud: 'test-google-client-id',
        exp: Math.floor(Date.now() / 1000) + 3600,
        email,
        email_verified: true,
        ...overrides,
      }),
    });
  }

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AUTH_ENABLED', 'true');
    vi.stubEnv('GOOGLE_CLIENT_ID', 'test-google-client-id');
    vi.stubEnv('PROMISE_ADMIN_EMAIL', 'Admin@example.test');
    vi.stubEnv('PROMISE_MEMBER_EMAIL', 'Member@example.test ');
    verifyIdTokenMock.mockReset();
    db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('authenticates the configured admin and creates the existing session', async () => {
    setVerifiedIdentity(' ADMIN@EXAMPLE.TEST ');
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'verified-admin-token', email: 'untrusted@example.test' });

    expect(login.status).toBe(200);
    expect(login.body).toEqual({ authenticated: true, role: 'admin' });
    expect(login.headers['set-cookie'][0]).toContain('promise_session=');
    expect(verifyIdTokenMock).toHaveBeenCalledWith({
      idToken: 'verified-admin-token',
      audience: 'test-google-client-id',
    });

    const session = await request(app)
      .get('/api/auth/session')
      .set('Cookie', login.headers['set-cookie'][0]);
    expect(session.status).toBe(200);
    expect(session.body).toEqual({ authenticated: true, role: 'admin' });
  });

  it('authenticates the configured member using the verified email', async () => {
    setVerifiedIdentity(' member@example.test ');
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'verified-member-token' });

    expect(login.status).toBe(200);
    expect(login.body).toEqual({ authenticated: true, role: 'member' });
    expect(login.headers['set-cookie'][0]).toContain('promise_session=');
  });

  it('rejects a verified Google account that is not configured for the workspace', async () => {
    setVerifiedIdentity('unknown@example.test');
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'verified-unknown-token' });

    expect(login.status).toBe(403);
    expect(login.headers['set-cookie']).toBeUndefined();
  });

  it('rejects an ID token that fails Google verification', async () => {
    verifyIdTokenMock.mockRejectedValue(new Error('invalid token'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'invalid-token' });

    expect(login.status).toBe(401);
    expect(login.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    ['audience', { aud: 'another-client-id' }],
    ['issuer', { iss: 'https://untrusted.example' }],
    ['expiration', { exp: Math.floor(Date.now() / 1000) - 1 }],
    ['email verification', { email_verified: false }],
  ])('rejects an ID token with invalid %s claims', async (_claim, overrides) => {
    setVerifiedIdentity('admin@example.test', overrides);
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'invalid-claims-token' });

    expect(login.status).toBe(401);
    expect(login.headers['set-cookie']).toBeUndefined();
  });

  it('reports missing Google client configuration without attempting verification', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    const config = await request(app).get('/api/auth/google/config');
    const login = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'some-token' });

    expect(config.status).toBe(503);
    expect(login.status).toBe(503);
    expect(verifyIdTokenMock).not.toHaveBeenCalled();
  });
});
