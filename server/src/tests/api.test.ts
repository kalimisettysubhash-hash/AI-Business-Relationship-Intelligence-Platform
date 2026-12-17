import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { resetDbInstanceForTest, closeDb } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';

describe('PROMISE API & Business Logic', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;
  const memberAuth = { Authorization: 'Bearer test-token' };
  const adminAuth = { Authorization: 'Bearer admin-token' };

  beforeEach(() => {
    process.env.GROQ_API_KEY = '';
    process.env.HINDSIGHT_API_KEY = '';
    process.env.HINDSIGHT_MODE = 'demo';
    process.env.API_AUTH_TOKEN = 'test-token';
    process.env.API_ADMIN_TOKEN = 'admin-token';
    process.env.NODE_ENV = 'test';
    db = resetDbInstanceForTest(':memory:');
    seedDatabase(db, false);
    app = createApp(db);
  });

  afterEach(() => {
    closeDb();
  });

  it('allows development API access while authentication is disabled', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(200);
    expect(res.body.customers).toBeDefined();
  });

  it('supports browser session login and session checks when authentication is enabled', async () => {
    const originalAuthEnabled = process.env.AUTH_ENABLED;
    try {
      process.env.AUTH_ENABLED = 'true';
      app = createApp(db);

      const unauthenticated = await request(app).get('/api/auth/session');
      expect(unauthenticated.status).toBe(401);

      const login = await request(app).post('/api/auth/login').send({ username: 'demo', password: 'demo' });
      expect(login.status).toBe(200);
      expect(login.headers['set-cookie']).toBeDefined();

      const session = await request(app)
        .get('/api/auth/session')
        .set('Cookie', login.headers['set-cookie'][0]);
      expect(session.status).toBe(200);
      expect(session.body).toMatchObject({ authenticated: true, role: 'admin' });

      const logout = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', login.headers['set-cookie'][0]);
      expect(logout.status).toBe(200);
      const expired = await request(app)
        .get('/api/auth/session')
        .set('Cookie', login.headers['set-cookie'][0]);
      expect(expired.status).toBe(401);
    } finally {
      if (originalAuthEnabled === undefined) delete process.env.AUTH_ENABLED;
      else process.env.AUTH_ENABLED = originalAuthEnabled;
    }
  });

  it('restricts technical settings and memory APIs to administrators', async () => {
    const previousAuthEnabled = process.env.AUTH_ENABLED;
    try {
      process.env.AUTH_ENABLED = 'true';
      app = createApp(db);
      expect((await request(app).get('/api/settings').set(memberAuth)).status).toBe(403);
      expect((await request(app).get('/api/memory/status').set(memberAuth)).status).toBe(403);
      expect((await request(app).get('/api/memory/logs').set(memberAuth)).status).toBe(403);
      expect((await request(app).post('/api/memory/reflect').set(memberAuth).send({ customer_id: 1, query: 'test' })).status).toBe(403);
      expect((await request(app).get('/api/settings').set(adminAuth)).status).toBe(200);
    } finally {
      if (previousAuthEnabled === undefined) delete process.env.AUTH_ENABLED;
      else process.env.AUTH_ENABLED = previousAuthEnabled;
    }
  });

  it('reports password recovery unavailable until email delivery is configured', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.SUPPORTMIND_FROM_EMAIL;
    delete process.env.SUPPORTMIND_PUBLIC_URL;
    const result = await request(app).post('/api/auth/password-recovery/request').send({ email: 'person@example.com' });
    expect(result.status).toBe(503);
    expect(result.body.error).toContain('not configured');
  });

  it('allows development frontend origins and configured origins, and rejects other origins', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalCorsOrigins = process.env.CORS_ORIGINS;
    try {
      process.env.NODE_ENV = 'development';
      process.env.CORS_ORIGINS = 'https://trusted.example';
      app = createApp(db);

      for (const origin of [
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:5175',
        'https://trusted.example',
      ]) {
        const res = await request(app).get('/api/health').set('Origin', origin);
        expect(res.status, origin).toBe(200);
        expect(res.headers['access-control-allow-origin'], origin).toBe(origin);
      }

      const rejected = await request(app)
        .get('/api/health')
        .set('Origin', 'http://localhost:5199');
      expect(rejected.status).toBe(403);
      expect(rejected.body).toEqual({ error: 'Origin not allowed' });
      expect(rejected.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalCorsOrigins === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = originalCorsOrigins;
    }
  });

  it('reports Cloud recall failure instead of answering from demo memories', async () => {
    const originalMode = process.env.HINDSIGHT_MODE;
    const originalKey = process.env.HINDSIGHT_API_KEY;
    const originalUrl = process.env.HINDSIGHT_API_URL;
    try {
      process.env.HINDSIGHT_MODE = 'cloud';
      process.env.HINDSIGHT_API_KEY = 'unit-test-key';
      process.env.HINDSIGHT_API_URL = 'http://localhost';
      db.prepare(`
        INSERT INTO app_settings (key, value) VALUES ('hindsight_mode', 'cloud')
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run();
      const customer = db.prepare("SELECT id FROM customers WHERE company_name = 'Acme Technologies'").get() as { id: number };
      const demoMemoryCountBefore = db.prepare('SELECT COUNT(*) AS count FROM demo_memories').get() as { count: number };

      const res = await request(app).post('/api/assistant/ask').send({
        customer_id: customer.id,
        question: 'What do you remember about Acme?',
      });

      expect(res.status).toBe(503);
      expect(res.body.error).toContain('Please try again later');
      expect(res.body.error).not.toContain('hindsight.test.invalid');
      expect(res.body.memory).toMatchObject({
        mode: 'cloud',
        retrieval: { success: false, isDemo: false, count: 0 },
        retention: { attempted: false, retained: false, status: 'skipped' },
      });
      expect(res.body.answer).toBeUndefined();
      expect(db.prepare('SELECT COUNT(*) AS count FROM demo_memories').get()).toEqual(demoMemoryCountBefore);
      expect(db.prepare("SELECT status, mode FROM memory_logs WHERE operation = 'recall' ORDER BY id DESC LIMIT 1").get())
        .toEqual({ status: 'failed', mode: 'cloud' });
    } finally {
      if (originalMode === undefined) delete process.env.HINDSIGHT_MODE;
      else process.env.HINDSIGHT_MODE = originalMode;
      if (originalKey === undefined) delete process.env.HINDSIGHT_API_KEY;
      else process.env.HINDSIGHT_API_KEY = originalKey;
      if (originalUrl === undefined) delete process.env.HINDSIGHT_API_URL;
      else process.env.HINDSIGHT_API_URL = originalUrl;
    }
  });

  it('seeds 5 fictional companies and computes dashboard metrics from DB', async () => {
    const res = await request(app).get('/api/dashboard').set(memberAuth);
    expect(res.status).toBe(200);
    expect(res.body.metrics.totalCustomers).toBe(5);
    expect(res.body.metrics.interactionsRecorded).toBeGreaterThanOrEqual(8);
    expect(res.body.metrics.overdueCommitments).toBeGreaterThanOrEqual(1);
    expect(res.body).not.toHaveProperty('systemStatus');
  });

  it('supports Customer CRUD and search/filter', async () => {
    const list = await request(app).get('/api/customers?search=Acme').set(memberAuth);
    expect(list.status).toBe(200);
    expect(list.body.customers.length).toBe(1);
    expect(list.body.customers[0].company_name).toBe('Acme Technologies');

    const created = await request(app).post('/api/customers').set(memberAuth).send({
      company_name: 'Orbit Robotics',
      industry: 'Automation',
      contact_person: 'Liam Vance',
      email: 'liam@orbitrobotics.io',
      relationship_status: 'prospect',
      health_score: 80,
    });
    expect(created.status).toBe(201);
    const id = created.body.customer.id;
    expect(created.body.customer).not.toHaveProperty('hindsight_bank_id');
    expect(created.body).not.toHaveProperty('hindsightProvisioning');

    const updated = await request(app).put(`/api/customers/${id}`).set(memberAuth).send({ health_score: 91 });
    expect(updated.status).toBe(200);
    expect(updated.body.customer.health_score).toBe(91);

    const deleted = await request(app).delete(`/api/customers/${id}`).set(memberAuth);
    expect(deleted.status).toBe(200);
    expect(deleted.body.deleted).toBe(true);
  });

  it('records interaction, extracts commitments without inventing deadlines, and retains demo memory', async () => {
    const customersRes = await request(app).get('/api/customers?search=NovaTech').set(memberAuth);
    const novaId = customersRes.body.customers[0].id;

    const rec = await request(app).post('/api/interactions').set(memberAuth).send({
      customer_id: novaId,
      interaction_type: 'call',
      interaction_date: new Date().toISOString(),
      participants: 'Dr. Priya Nair, Alex Rivera',
      subject: 'Security Questionnaire Follow-up',
      raw_notes: 'Dr. Nair prefers async email summaries. She requested SOC2 Type II report.',
      requirements_text: 'SOC2 Type II report',
      promises_text: 'Alex Rivera promised to send SOC2 Type II report',
    });

    expect(rec.status).toBe(201);
    expect(rec.body.processing.ai.status).toBe('demo');
    expect(rec.body.processing.hindsight.status).toBe('demo');
    const extractedComms = rec.body.processing.ai.extracted.commitments;
    expect(extractedComms.length).toBe(1);
    // Must NOT invent a deadline when none was provided
    expect(extractedComms[0].dueDate).toBeNull();
  });

  it('creates, updates, and completes commitments', async () => {
    const customersRes = await request(app).get('/api/customers?search=BlueWave').set(memberAuth);
    const blueId = customersRes.body.customers[0].id;

    const created = await request(app).post('/api/commitments').set(memberAuth).send({
      customer_id: blueId,
      title: 'Send Singapore hub pricing sheet',
      responsible_person: 'Alex Rivera',
      priority: 'high',
    });
    expect(created.status).toBe(201);
    expect(created.body.commitment.due_date).toBeNull();

    const completed = await request(app)
      .put(`/api/commitments/${created.body.commitment.id}`).set(memberAuth)
      .send({ status: 'completed' });
    expect(completed.status).toBe(200);
    expect(completed.body.commitment.status).toBe('completed');
  });

  it('generates grounded 13-section meeting briefing and isolates customer memory in assistant', async () => {
    const acmeRes = await request(app).get('/api/customers?search=Acme').set(memberAuth);
    const acmeId = acmeRes.body.customers[0].id;

    const brief = await request(app).post('/api/briefings/generate').set(memberAuth).send({
      customer_id: acmeId,
      objective: 'Confirm EU-Central DPA and finalize MSA',
    });
    expect(brief.status).toBe(201);
    expect(brief.body.briefing.content.customerOverview).toContain('Acme Technologies');
    expect(brief.body.briefing.content.openCommitments.length).toBeGreaterThanOrEqual(1);

    const ask = await request(app).post('/api/assistant/ask').set(memberAuth).send({
      question: 'What did Acme Technologies request?',
      customer_id: acmeId,
    });
    expect(ask.status).toBe(200);
    expect(ask.body.scopedCustomer.company_name).toBe('Acme Technologies');
    expect(ask.body.answer).toContain('Acme');
    // Must not leak unrelated customer data
    expect(ask.body.answer).not.toContain('NovaTech');
  });

  it('refuses demo reset while real customer data exists', async () => {
    await request(app).post('/api/customers').set(adminAuth).send({
      company_name: 'Temporary Corp',
      industry: 'Tech',
      contact_person: 'Test User',
      email: 'test@temp.io',
    });
    const reset = await request(app).post('/api/settings/reset-demo').set(adminAuth).send({});
    expect(reset.status).toBe(409);
    expect(reset.body.error).toContain('real customer records');

    const list = await request(app).get('/api/customers').set(memberAuth);
    expect(list.body.customers.length).toBe(6);
  });

  it('resets a demo-only dataset cleanly', async () => {
    const reset = await request(app).post('/api/settings/reset-demo').set(adminAuth).send({});
    expect(reset.status).toBe(200);
    expect(reset.body.seeded).toBe(true);

    const list = await request(app).get('/api/customers').set(memberAuth);
    expect(list.body.customers.length).toBe(5);
  });
});
