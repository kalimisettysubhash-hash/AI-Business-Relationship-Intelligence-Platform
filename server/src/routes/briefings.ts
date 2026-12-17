import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { recallCustomerMemories } from '../services/hindsightService.js';
import { generateBriefingWithLlm } from '../services/llmService.js';
import { syncOverdueCommitments } from '../services/intelligenceService.js';

const GenerateBriefingSchema = z.object({
  customer_id: z.coerce.number().int().positive('Customer is required'),
  objective: z.string().trim().optional().default(''),
});

export function createBriefingsRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', (req, res) => {
    try {
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
      let sql = `
        SELECT b.id, b.customer_id, b.objective, b.content_json, b.created_at, cu.company_name
        FROM briefings b
        JOIN customers cu ON cu.id = b.customer_id
      `;
      const params: unknown[] = [];
      if (customerId) {
        sql += ' WHERE b.customer_id = ?';
        params.push(customerId);
      }
      sql += ' ORDER BY b.created_at DESC, b.id DESC';
      const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown> & { content_json: string }>;
      const briefings = rows.map(({ content_json, ...r }) => ({
        ...r,
        content: JSON.parse(content_json),
      }));
      res.json({ briefings });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load briefings' });
    }
  });

  router.post('/generate', async (req, res) => {
    try {
      syncOverdueCommitments(db);
      const parsed = GenerateBriefingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request' });
        return;
      }

      const { customer_id, objective } = parsed.data;
      const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id) as
        | {
            id: number;
            company_name: string;
            industry: string;
            contact_person: string;
            relationship_status: string;
            health_score: number;
            relationship_owner: string;
            summary_notes: string;
            hindsight_bank_id: string;
          }
        | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const interactions = db
        .prepare(
          'SELECT interaction_date, interaction_type, subject, ai_summary, raw_notes FROM interactions WHERE customer_id = ? ORDER BY interaction_date DESC LIMIT 10'
        )
        .all(customer_id) as Array<{
        interaction_date: string;
        interaction_type: string;
        subject: string;
        ai_summary: string;
        raw_notes: string;
      }>;

      const facts = db
        .prepare('SELECT category, content FROM extracted_facts WHERE customer_id = ? ORDER BY id DESC')
        .all(customer_id) as Array<{ category: string; content: string }>;

      const commitments = db
        .prepare(
          'SELECT title, status, due_date, responsible_person, priority FROM commitments WHERE customer_id = ? ORDER BY due_date ASC NULLS LAST'
        )
        .all(customer_id) as Array<{
        title: string;
        status: string;
        due_date: string | null;
        responsible_person: string;
        priority: string;
      }>;

      const recallQuery = objective
        ? `${objective} â€” requirements, objections, pricing, decisions, preferences for ${customer.company_name}`
        : `Complete relationship history, requirements, objections, pricing, decisions, and preferences for ${customer.company_name}`;

      const recalled = await recallCustomerMemories(db, {
        customerId: customer_id,
        bankId: customer.hindsight_bank_id,
        query: recallQuery,
        limit: 12,
      });

      const llmResult = await generateBriefingWithLlm(db, {
        customer,
        objective,
        interactions,
        facts,
        commitments,
        recalledMemories: recalled.memories.map((m) => ({
          text: m.text,
          type: m.type,
          isDemo: m.isDemo,
        })),
      });

      const hindsightUsed = !recalled.isDemo && recalled.success && recalled.memories.length > 0 ? 1 : 0;

      const info = db
        .prepare(`
          INSERT INTO briefings (customer_id, objective, content_json, hindsight_used, llm_mode)
          VALUES (?, ?, ?, ?, ?)
        `)
        .run(customer_id, objective, JSON.stringify(llmResult.briefing), hindsightUsed, llmResult.mode);

      const savedId = Number(info.lastInsertRowid);
      const saved = db
        .prepare(`SELECT b.id, b.customer_id, b.objective, b.created_at, cu.company_name
          FROM briefings b JOIN customers cu ON cu.id = b.customer_id WHERE b.id = ?`)
        .get(savedId) as Record<string, unknown>;

      res.status(201).json({
        briefing: {
          ...saved,
          content: llmResult.briefing,
        },
        memoriesRecalled: recalled.memories.map(({ id, text, type, context, occurred_start, isDemo }) => ({
          id, text, type, context, occurred_start, isDemo,
        })),
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to generate briefing' });
    }
  });

  return router;
}
