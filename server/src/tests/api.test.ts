import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { resetDbInstanceForTest, closeDb } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../app.js';

describe('PROMISE API & Business Logic', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    process.env.GROQ_API_KEY = '';
    process.env.HINDSIGHT_API_KEY = '';
    process.env.HINDSIGHT_MODE = 'demo';
    db = resetDbInstanceForTest(':memory:');
    seedDatabase(db, false);
    app = createApp(db);
  });

  afterEach(() => {
    closeDb();
  });

  it('seeds 5 fictional companies and computes dashboard metrics from DB', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.metrics.totalCustomers).toBe(5);
    expect(res.body.metrics.interactionsRecorded).toBeGreaterThanOrEqual(8);
    expect(res.body.metrics.overdueCommitments).toBeGreaterThanOrEqual(1);
    expect(res.body.systemStatus.hindsight.mode).toBe('demo');
    expect(res.body.systemStatus.llm.provider).toBe('demo');
  });

  it('supports Customer CRUD and search/filter', async () => {
    const list = await request(app).get('/api/customers?search=Acme');
    expect(list.status).toBe(200);
    expect(list.body.customers.length).toBe(1);
    expect(list.body.customers[0].company_name).toBe('Acme Technologies');

    const created = await request(app).post('/api/customers').send({
      company_name: 'Orbit Robotics',
      industry: 'Automation',
      contact_person: 'Liam Vance',
      email: 'liam@orbitrobotics.io',
      relationship_status: 'prospect',
      health_score: 80,
    });
    expect(created.status).toBe(201);
    const id = created.body.customer.id;
    expect(created.body.customer.hindsight_bank_id).toContain('promise-customer-orbit-robotics');

    const updated = await request(app).put(`/api/customers/${id}`).send({ health_score: 91 });
    expect(updated.status).toBe(200);
    expect(updated.body.customer.health_score).toBe(91);

    const deleted = await request(app).delete(`/api/customers/${id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.deleted).toBe(true);
  });

  it('records interaction, extracts commitments without inventing deadlines, and retains demo memory', async () => {
    const customersRes = await request(app).get('/api/customers?search=NovaTech');
    const novaId = customersRes.body.customers[0].id;

    const rec = await request(app).post('/api/interactions').send({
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
    const customersRes = await request(app).get('/api/customers?search=BlueWave');
    const blueId = customersRes.body.customers[0].id;

    const created = await request(app).post('/api/commitments').send({
      customer_id: blueId,
      title: 'Send Singapore hub pricing sheet',
      responsible_person: 'Alex Rivera',
      priority: 'high',
    });
    expect(created.status).toBe(201);
    expect(created.body.commitment.due_date).toBeNull();

    const completed = await request(app)
      .put(`/api/commitments/${created.body.commitment.id}`)
      .send({ status: 'completed' });
    expect(completed.status).toBe(200);
    expect(completed.body.commitment.status).toBe('completed');
  });

  it('generates grounded 13-section meeting briefing and isolates customer memory in assistant', async () => {
    const acmeRes = await request(app).get('/api/customers?search=Acme');
    const acmeId = acmeRes.body.customers[0].id;

    const brief = await request(app).post('/api/briefings/generate').send({
      customer_id: acmeId,
      objective: 'Confirm EU-Central DPA and finalize MSA',
    });
    expect(brief.status).toBe(201);
    expect(brief.body.briefing.content.customerOverview).toContain('Acme Technologies');
    expect(brief.body.briefing.content.openCommitments.length).toBeGreaterThanOrEqual(1);

    const ask = await request(app).post('/api/assistant/ask').send({
      question: 'What did Acme Technologies request?',
      customer_id: acmeId,
    });
    expect(ask.status).toBe(200);
    expect(ask.body.scopedCustomer.company_name).toBe('Acme Technologies');
    expect(ask.body.answer).toContain('Acme');
    // Must not leak unrelated customer data
    expect(ask.body.answer).not.toContain('NovaTech');
  });

  it('resets demo dataset cleanly', async () => {
    await request(app).post('/api/customers').send({
      company_name: 'Temporary Corp',
      industry: 'Tech',
      contact_person: 'Test User',
      email: 'test@temp.io',
    });
    const reset = await request(app).post('/api/settings/reset-demo').send({});
    expect(reset.status).toBe(200);
    expect(reset.body.seeded).toBe(true);

    const list = await request(app).get('/api/customers');
    expect(list.body.customers.length).toBe(5);
  });
});
