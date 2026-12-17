import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { syncOverdueCommitments } from '../services/intelligenceService.js';

const CommitmentInputSchema = z.object({
  customer_id: z.coerce.number().int().positive('Customer is required'),
  interaction_id: z.coerce.number().int().positive().nullable().optional().default(null),
  title: z.string().trim().min(1, 'Commitment title is required'),
  description: z.string().trim().optional().default(''),
  responsible_person: z.string().trim().min(1, 'Responsible person is required'),
  due_date: z.string().trim().nullable().optional().default(null),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  status: z.enum(['pending', 'in_progress', 'completed', 'overdue', 'cancelled']).optional().default('pending'),
});

export function createCommitmentsRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', (req, res) => {
    try {
      syncOverdueCommitments(db);
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
      const status = String(req.query.status || '').trim();
      const priority = String(req.query.priority || '').trim();

      let sql = `
        SELECT cm.id, cm.customer_id, cm.interaction_id, cm.title, cm.description,
          cm.responsible_person, cm.due_date, cm.priority, cm.status, cm.is_demo,
          cm.created_at, cu.company_name, i.subject as source_interaction_subject
        FROM commitments cm
        JOIN customers cu ON cu.id = cm.customer_id
        LEFT JOIN interactions i ON i.id = cm.interaction_id
        WHERE 1=1
      `;
      const params: unknown[] = [];

      if (customerId) {
        sql += ` AND cm.customer_id = ?`;
        params.push(customerId);
      }
      if (status && status !== 'all') {
        sql += ` AND cm.status = ?`;
        params.push(status);
      }
      if (priority && priority !== 'all') {
        sql += ` AND cm.priority = ?`;
        params.push(priority);
      }

      sql += ` ORDER BY CASE cm.status WHEN 'overdue' THEN 0 WHEN 'pending' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END, cm.due_date ASC NULLS LAST, cm.id DESC`;
      const rows = db.prepare(sql).all(...params);
      res.json({ commitments: rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch commitments' });
    }
  });

  router.post('/', (req, res) => {
    try {
      const parsed = CommitmentInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid commitment data' });
        return;
      }

      const d = parsed.data;
      const info = db
        .prepare(`
          INSERT INTO commitments (
            customer_id, interaction_id, title, description, responsible_person,
            due_date, priority, status, is_demo
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
        `)
        .run(
          d.customer_id,
          d.interaction_id || null,
          d.title,
          d.description,
          d.responsible_person,
          d.due_date || null,
          d.priority,
          d.status
        );

      const created = db
        .prepare(`
          SELECT cm.id, cm.customer_id, cm.interaction_id, cm.title, cm.description,
            cm.responsible_person, cm.due_date, cm.priority, cm.status, cm.is_demo,
            cm.created_at, cu.company_name
          FROM commitments cm
          JOIN customers cu ON cu.id = cm.customer_id
          WHERE cm.id = ?
        `)
        .get(Number(info.lastInsertRowid));
      res.status(201).json({ commitment: created });
    } catch (err) {
      res.status(500).json({ error: 'Failed to create commitment' });
    }
  });

  router.put('/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT id FROM commitments WHERE id = ?').get(id);
      if (!existing) {
        res.status(404).json({ error: 'Commitment not found' });
        return;
      }

      const parsed = CommitmentInputSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update data' });
        return;
      }

      const d = parsed.data;
      db.prepare(`
        UPDATE commitments SET
          title = COALESCE(?, title),
          description = COALESCE(?, description),
          responsible_person = COALESCE(?, responsible_person),
          due_date = CASE WHEN ? THEN ? ELSE due_date END,
          priority = COALESCE(?, priority),
          status = COALESCE(?, status),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        d.title ?? null,
        d.description ?? null,
        d.responsible_person ?? null,
        d.due_date !== undefined ? 1 : 0,
        d.due_date ?? null,
        d.priority ?? null,
        d.status ?? null,
        id
      );

      const updated = db
        .prepare(`
          SELECT cm.id, cm.customer_id, cm.interaction_id, cm.title, cm.description,
            cm.responsible_person, cm.due_date, cm.priority, cm.status, cm.is_demo,
            cm.created_at, cu.company_name
          FROM commitments cm
          JOIN customers cu ON cu.id = cm.customer_id
          WHERE cm.id = ?
        `)
        .get(id);
      res.json({ commitment: updated });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update commitment' });
    }
  });

  router.delete('/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const info = db.prepare('DELETE FROM commitments WHERE id = ?').run(id);
      if (info.changes === 0) {
        res.status(404).json({ error: 'Commitment not found' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({ error: 'Failed to delete commitment' });
    }
  });

  return router;
}
