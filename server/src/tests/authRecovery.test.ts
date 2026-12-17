import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPasswordRecovery, resetPassword, validateCredentials } from '../auth.js';
import { SCHEMA_SQL } from '../db/schema.js';

describe('token-based password recovery', () => {
  let db: Database.Database;
  const sendEmail = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('PROMISE_ADMIN_USERNAME', 'recovery-admin');
    vi.stubEnv('PROMISE_ADMIN_PASSWORD', 'old-test-password');
    vi.stubEnv('PROMISE_ADMIN_EMAIL', 'admin@example.test');
    vi.stubEnv('RESEND_API_KEY', 'unit-test-only');
    vi.stubEnv('SUPPORTMIND_FROM_EMAIL', 'support@example.test');
    vi.stubEnv('SUPPORTMIND_PUBLIC_URL', 'https://supportmind.example');
    sendEmail.mockReset();
    sendEmail.mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', sendEmail);
    db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
  });

  afterEach(() => {
    db.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('sends a hashed, single-use token and replaces the configured password', async () => {
    await requestPasswordRecovery(db, 'ADMIN@example.test');
    expect(sendEmail).toHaveBeenCalledOnce();
    const requestBody = JSON.parse(String(sendEmail.mock.calls[0]?.[1]?.body)) as { text: string };
    const resetUrl = new URL(requestBody.text.match(/https:\/\/[^\s]+/)?.[0] || '');
    const token = resetUrl.searchParams.get('token');
    expect(token).toBeTruthy();
    expect(db.prepare('SELECT token_hash FROM password_reset_tokens').get()).not.toEqual({ token_hash: token });

    expect(resetPassword(db, token!, 'a-new-test-password')).toBe(true);
    expect(validateCredentials(db, 'recovery-admin', 'a-new-test-password')).toBe('admin');
    expect(validateCredentials(db, 'recovery-admin', 'old-test-password')).toBeNull();
    expect(resetPassword(db, token!, 'another-test-password')).toBe(false);
  });

  it('does not send email for an unknown account address', async () => {
    await requestPasswordRecovery(db, 'nobody@example.test');
    expect(sendEmail).not.toHaveBeenCalled();
    expect(db.prepare('SELECT COUNT(*) AS count FROM password_reset_tokens').get()).toEqual({ count: 0 });
  });

  it('consumes a token when email delivery fails', async () => {
    sendEmail.mockRejectedValueOnce(new Error('private provider detail'));
    await expect(requestPasswordRecovery(db, 'admin@example.test')).rejects.toThrow('Unable to send the password reset email');
    const tokens = db.prepare('SELECT used_at FROM password_reset_tokens').all() as Array<{ used_at: string | null }>;
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.used_at).not.toBeNull();
  });
});
