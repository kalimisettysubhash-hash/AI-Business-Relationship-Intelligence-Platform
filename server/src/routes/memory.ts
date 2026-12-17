import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  getHindsightConnectionStatus,
  recallCustomerMemories,
  reflectCustomerMemories,
} from '../services/hindsightService.js';
import { requireAdmin } from '../auth.js';

const RecallRequestSchema = z.object({
  customer_id: z.coerce.number().int().positive(),
  query: z.string().trim().min(1, 'Query is required'),
  limit: z.coerce.number().int().min(1).max(30).optional().default(10),
});

export function createMemoryRouter(db: Database.Database): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get('/status', async (_req, res) => {
    try {
      const status = await getHindsightConnectionStatus(db);
      const totals = db
        .prepare(`
          SELECT
            COUNT(*) as total_ops,
            SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as live_success,
            SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_ops,
            SUM(CASE WHEN status = 'demo' THEN 1 ELSE 0 END) as demo_ops
          FROM memory_logs
        `)
        .get();

      res.json({ status, stats: totals });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get memory status' });
    }
  });

  router.get('/logs', (req, res) => {
    try {
      const limit = Math.min(Number(req.query.limit || 50), 100);
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;

      let sql = `
        SELECT ml.*, cu.company_name
        FROM memory_logs ml
        LEFT JOIN customers cu ON cu.id = ml.customer_id
      `;
      const params: unknown[] = [];
      if (customerId) {
        sql += ' WHERE ml.customer_id = ?';
        params.push(customerId);
      }
      sql += ' ORDER BY ml.id DESC LIMIT ?';
      params.push(limit);

      const logs = db.prepare(sql).all(...params);
      res.json({ logs });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch memory logs' });
    }
  });

  router.get('/customers', (_req, res) => {
    const customers = db.prepare('SELECT id, company_name, hindsight_bank_id, is_demo FROM customers ORDER BY company_name').all();
    res.json({ customers });
  });

  router.get('/customer/:customerId', async (req, res) => {
    try {
      const customerId = Number(req.params.customerId);
      const customer = db.prepare('SELECT id, company_name, hindsight_bank_id FROM customers WHERE id = ?').get(customerId) as
        | { id: number; company_name: string; hindsight_bank_id: string }
        | undefined;
      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const result = await recallCustomerMemories(db, {
        customerId,
        bankId: customer.hindsight_bank_id,
        query: `All key facts, requirements, objections, pricing, decisions, and preferences for ${customer.company_name}`,
        limit: 20,
      });

      res.json({ customer, result });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load customer memories' });
    }
  });

  router.post('/recall', async (req, res) => {
    try {
      const parsed = RecallRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recall request' });
        return;
      }

      const customer = db
        .prepare('SELECT id, company_name, hindsight_bank_id FROM customers WHERE id = ?')
        .get(parsed.data.customer_id) as { id: number; company_name: string; hindsight_bank_id: string } | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const result = await recallCustomerMemories(db, {
        customerId: customer.id,
        bankId: customer.hindsight_bank_id,
        query: parsed.data.query,
        limit: parsed.data.limit,
      });

      res.json({ customer, result });
    } catch (err) {
      res.status(500).json({ error: 'Recall failed' });
    }
  });

  router.post('/reflect', async (req, res) => {
    try {
      const parsed = RecallRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reflect request' });
        return;
      }

      const customer = db
        .prepare('SELECT id, company_name, hindsight_bank_id FROM customers WHERE id = ?')
        .get(parsed.data.customer_id) as { id: number; company_name: string; hindsight_bank_id: string } | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }

      const result = await reflectCustomerMemories(db, {
        customerId: customer.id,
        bankId: customer.hindsight_bank_id,
        query: parsed.data.query,
      });

      res.json({ customer, result });
    } catch (err) {
      res.status(500).json({ error: 'Reflect failed' });
    }
  });

  return router;
}
