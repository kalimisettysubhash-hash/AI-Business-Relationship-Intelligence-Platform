import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  provisionCustomerMemoryBank,
  recallCustomerMemories,
  reflectCustomerMemories,
} from '../services/hindsightService.js';
import { syncOverdueCommitments } from '../services/intelligenceService.js';

const CustomerInputSchema = z.object({
  company_name: z.string().trim().min(1, 'Company name is required'),
  industry: z.string().trim().min(1, 'Industry is required'),
  contact_person: z.string().trim().min(1, 'Contact person is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().optional().default(''),
  company_size: z.string().trim().optional().default('Mid-Market'),
  relationship_owner: z.string().trim().optional().default('Alex Rivera'),
  relationship_status: z.enum(['active', 'at_risk', 'prospect', 'expanding', 'inactive']).optional().default('active'),
  health_score: z.number().int().min(0).max(100).optional().default(75),
  next_follow_up_at: z.string().trim().nullable().optional().default(null),
  summary_notes: z.string().trim().optional().default(''),
});

function slugifyBankId(companyName: string): string {
  const slug = companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `promise-customer-${slug || 'account'}-${Date.now().toString(36)}`;
}

export function createCustomersRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', (req, res) => {
    try {
      syncOverdueCommitments(db);
      const search = String(req.query.search || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();
      const sort = String(req.query.sort || 'updated_at');

      let sql = `
        SELECT c.id, c.company_name, c.industry, c.contact_person, c.email, c.phone,
          c.company_size, c.relationship_owner, c.relationship_status, c.health_score,
          c.last_interaction_at, c.next_follow_up_at, c.summary_notes, c.is_demo,
          c.created_at, c.updated_at,
          (SELECT COUNT(*) FROM interactions i WHERE i.customer_id = c.id) as interaction_count,
          (SELECT COUNT(*) FROM commitments cm WHERE cm.customer_id = c.id AND cm.status IN ('pending', 'in_progress', 'overdue')) as open_commitments_count
        FROM customers c
        WHERE 1=1
      `;
      const params: unknown[] = [];

      if (search) {
        sql += ` AND (LOWER(c.company_name) LIKE ? OR LOWER(c.contact_person) LIKE ? OR LOWER(c.industry) LIKE ? OR LOWER(c.email) LIKE ?)`;
        const pat = `%${search}%`;
        params.push(pat, pat, pat, pat);
      }
      if (status && status !== 'all') {
        sql += ` AND c.relationship_status = ?`;
        params.push(status);
      }

      const orderMap: Record<string, string> = {
        company_name: 'c.company_name ASC',
        health_desc: 'c.health_score DESC',
        health_asc: 'c.health_score ASC',
        last_interaction: 'c.last_interaction_at DESC NULLS LAST',
        updated_at: 'c.updated_at DESC',
      };
      sql += ` ORDER BY ${orderMap[sort] || 'c.updated_at DESC'}`;

      const rows = db.prepare(sql).all(...params);
      res.json({ customers: rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch customers' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      syncOverdueCommitments(db);
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid customer ID' });
        return;
      }

      const customer = db.prepare(`SELECT id, company_name, industry, contact_person, email, phone,
        company_size, relationship_owner, relationship_status, health_score, last_interaction_at,
        next_follow_up_at, summary_notes, is_demo, created_at, updated_at, hindsight_bank_id
        FROM customers WHERE id = ?`).get(id) as
        | (Record<string, unknown> & { id: number; company_name: string; hindsight_bank_id: string })
        | undefined;
      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      const { hindsight_bank_id: bankId, ...customerProfile } = customer;

      const contacts = db.prepare('SELECT id, customer_id, name, title, email, phone, is_primary FROM contacts WHERE customer_id = ? ORDER BY is_primary DESC, id ASC').all(id);
      const interactions = db
        .prepare(`SELECT id, customer_id, interaction_type, interaction_date, participants, subject,
          raw_notes, requirements_text, objections_text, pricing_text, decisions_text, promises_text,
          next_steps_text, ai_summary, ai_status, hindsight_status, is_demo, created_at
          FROM interactions WHERE customer_id = ? ORDER BY interaction_date DESC, id DESC`)
        .all(id);
      const facts = db
        .prepare('SELECT id, interaction_id, customer_id, category, content, source_type, resolved, created_at FROM extracted_facts WHERE customer_id = ? ORDER BY created_at DESC, id DESC')
        .all(id);
      const commitments = db
        .prepare(`SELECT id, customer_id, interaction_id, title, description, responsible_person,
          due_date, priority, status, is_demo, created_at FROM commitments WHERE customer_id = ?
          ORDER BY CASE status WHEN 'overdue' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END, due_date ASC NULLS LAST`)
        .all(id);

      const recalled = await recallCustomerMemories(db, {
        customerId: id,
        bankId,
        query: `Key requirements, objections, pricing, decisions, and preferences for ${customer.company_name}`,
        limit: 10,
      });

      res.json({
        customer: customerProfile,
        contacts,
        interactions,
        facts,
        commitments,
        memories: { memories: recalled.memories.map(({ id, text, type, context, occurred_start, isDemo }) => ({ id, text, type, context, occurred_start, isDemo })) },
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load customer profile' });
    }
  });

  router.post('/', async (req, res) => {
    try {
      const parsed = CustomerInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
        return;
      }
      const d = parsed.data;
      const bankId = slugifyBankId(d.company_name);

      const createCustomer = db.transaction(() => {
        const info = db
          .prepare(`
            INSERT INTO customers (
              company_name, industry, contact_person, email, phone, company_size,
              relationship_owner, relationship_status, health_score, next_follow_up_at,
              hindsight_bank_id, summary_notes, is_demo
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          `)
          .run(
            d.company_name,
            d.industry,
            d.contact_person,
            d.email,
            d.phone,
            d.company_size,
            d.relationship_owner,
            d.relationship_status,
            d.health_score,
            d.next_follow_up_at || null,
            bankId,
            d.summary_notes
          );
        const customerId = Number(info.lastInsertRowid);
        db.prepare(`
          INSERT INTO contacts (customer_id, name, title, email, phone, is_primary)
          VALUES (?, ?, 'Primary Contact', ?, ?, 1)
        `).run(customerId, d.contact_person, d.email, d.phone);
        return customerId;
      });
      const customerId = createCustomer();
      const created = db.prepare(`SELECT id, company_name, industry, contact_person, email, phone,
        company_size, relationship_owner, relationship_status, health_score, last_interaction_at,
        next_follow_up_at, summary_notes, is_demo, created_at, updated_at FROM customers WHERE id = ?`).get(customerId);
      await provisionCustomerMemoryBank(db, { customerId, bankId });
      res.status(201).json({ customer: created });
    } catch (err) {
      res.status(500).json({ error: 'Failed to create customer' });
    }
  });

  router.put('/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT id FROM customers WHERE id = ?').get(id);
      if (!existing) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const parsed = CustomerInputSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
        return;
      }

      const d = parsed.data;
      db.prepare(`
        UPDATE customers SET
          company_name = COALESCE(?, company_name),
          industry = COALESCE(?, industry),
          contact_person = COALESCE(?, contact_person),
          email = COALESCE(?, email),
          phone = COALESCE(?, phone),
          company_size = COALESCE(?, company_size),
          relationship_owner = COALESCE(?, relationship_owner),
          relationship_status = COALESCE(?, relationship_status),
          health_score = COALESCE(?, health_score),
          next_follow_up_at = CASE WHEN ? THEN ? ELSE next_follow_up_at END,
          summary_notes = COALESCE(?, summary_notes),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        d.company_name ?? null,
        d.industry ?? null,
        d.contact_person ?? null,
        d.email ?? null,
        d.phone ?? null,
        d.company_size ?? null,
        d.relationship_owner ?? null,
        d.relationship_status ?? null,
        d.health_score ?? null,
        d.next_follow_up_at !== undefined ? 1 : 0,
        d.next_follow_up_at ?? null,
        d.summary_notes ?? null,
        id
      );

      const updated = db.prepare(`SELECT id, company_name, industry, contact_person, email, phone,
        company_size, relationship_owner, relationship_status, health_score, last_interaction_at,
        next_follow_up_at, summary_notes, is_demo, created_at, updated_at FROM customers WHERE id = ?`).get(id);
      res.json({ customer: updated });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update customer' });
    }
  });

  router.delete('/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const info = db.prepare('DELETE FROM customers WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete customer' });
    }
  });

  router.post('/:id/intelligence', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as
        | { id: number; company_name: string; hindsight_bank_id: string }
        | undefined;
      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const reflection = await reflectCustomerMemories(db, {
        customerId: id,
        bankId: customer.hindsight_bank_id,
        query: `Synthesize the evolving relationship history, key requirements, recurring objections, pricing status, and next best actions for ${customer.company_name}.`,
      });

      res.json({ reflection: { text: reflection.text } });
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate intelligence' });
    }
  });

  return router;
}
