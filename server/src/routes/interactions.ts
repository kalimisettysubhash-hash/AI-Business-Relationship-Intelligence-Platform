import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { extractInteractionWithLlm } from '../services/llmService.js';
import { retainCustomerMemory } from '../services/hindsightService.js';

const InteractionInputSchema = z.object({
  customer_id: z.coerce.number().int().positive('Customer is required'),
  interaction_type: z.enum(['meeting', 'call', 'email', 'negotiation', 'follow_up', 'other']),
  interaction_date: z.string().trim().datetime({ offset: true, message: 'Date and time must be ISO-8601' }),
  participants: z.string().trim().max(500).optional().default(''),
  subject: z.string().trim().min(1, 'Subject is required').max(200),
  raw_notes: z.string().trim().min(5, 'Conversation notes are required').max(100000),
  requirements_text: z.string().trim().optional().default(''),
  objections_text: z.string().trim().optional().default(''),
  pricing_text: z.string().trim().optional().default(''),
  decisions_text: z.string().trim().optional().default(''),
  promises_text: z.string().trim().optional().default(''),
  next_steps_text: z.string().trim().optional().default(''),
});

async function processInteractionPipeline(
  db: Database.Database,
  interactionId: number,
  customer: { id: number; company_name: string; hindsight_bank_id: string },
  input: z.infer<typeof InteractionInputSchema>
) {
  // 1. AI Extraction
  const aiResult = await extractInteractionWithLlm(db, {
    customerName: customer.company_name,
    interactionType: input.interaction_type,
    subject: input.subject,
    participants: input.participants,
    rawNotes: input.raw_notes,
    requirementsText: input.requirements_text,
    objectionsText: input.objections_text,
    pricingText: input.pricing_text,
    decisionsText: input.decisions_text,
    promisesText: input.promises_text,
    nextStepsText: input.next_steps_text,
  });

  const aiStatus = aiResult.error ? 'failed' : aiResult.mode === 'groq' ? 'processed' : 'demo';

  // Replace only AI-generated facts on retry; preserve manually recorded facts.
  db.prepare("DELETE FROM extracted_facts WHERE interaction_id = ? AND source_type = 'ai'").run(interactionId);

  const insertFact = db.prepare(`
    INSERT INTO extracted_facts (interaction_id, customer_id, category, content, source_type)
    VALUES (?, ?, ?, ?, ?)
  `);

  const sourceType = aiResult.mode === 'groq' ? 'ai' : 'demo';
  const extracted = aiResult.data;

  const saveFactsTx = db.transaction(() => {
    for (const f of extracted.facts) insertFact.run(interactionId, customer.id, 'fact', f, sourceType);
    for (const p of extracted.preferences) insertFact.run(interactionId, customer.id, 'preference', p, sourceType);
    for (const r of extracted.requirements) insertFact.run(interactionId, customer.id, 'requirement', r, sourceType);
    for (const o of extracted.objections) insertFact.run(interactionId, customer.id, 'objection', o, sourceType);
    for (const pr of extracted.pricingDiscussions) insertFact.run(interactionId, customer.id, 'pricing', pr, sourceType);
    for (const d of extracted.decisions) insertFact.run(interactionId, customer.id, 'decision', d, sourceType);
    for (const fu of extracted.followUpActions) insertFact.run(interactionId, customer.id, 'follow_up', fu, sourceType);

    // Reconcile only AI suggestions. Human-confirmed commitments are preserved.
    db.prepare("DELETE FROM commitments WHERE interaction_id = ? AND source_type = 'ai' AND review_status = 'suggested'").run(interactionId);
    const insertCommitment = db.prepare(`
      INSERT INTO commitments (
        customer_id, interaction_id, title, description, responsible_person,
        due_date, priority, status, source_type, review_status, confidence, is_demo
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'ai', 'suggested', NULL, 0)
    `);
    for (const cm of extracted.commitments) {
      insertCommitment.run(
        customer.id,
        interactionId,
        cm.title,
        cm.description,
        cm.responsiblePerson,
        cm.dueDate || null,
        cm.priority
      );
    }

    db.prepare(`
      UPDATE interactions
      SET ai_summary = ?, ai_status = ?, ai_error = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(extracted.summary, aiStatus, aiResult.error || null, interactionId);
  });

  saveFactsTx();

  // 2. Hindsight Retention
  const memoryPayload = [
    `Customer: ${customer.company_name}`,
    `Interaction (${input.interaction_type} on ${input.interaction_date}): ${input.subject}`,
    `Participants: ${input.participants || 'Not specified'}`,
    `Summary: ${extracted.summary}`,
    extracted.memoryStatements.length > 0 ? `Key Points:\n- ${extracted.memoryStatements.join('\n- ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const retainResult = await retainCustomerMemory(db, {
    customerId: customer.id,
    interactionId,
    bankId: customer.hindsight_bank_id,
    content: memoryPayload,
    context: `${input.interaction_type}: ${input.subject}`,
    memoryType: 'experience',
    metadata: {
      interaction_type: input.interaction_type,
      subject: input.subject,
    },
  });

  db.prepare(`
    UPDATE interactions
    SET hindsight_status = ?, hindsight_error = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(retainResult.status, retainResult.error || null, interactionId);

  return {
    ai: {
      status: aiStatus,
      mode: aiResult.mode,
      error: aiResult.error || null,
      extracted,
    },
    hindsight: retainResult,
  };
}

export function createInteractionsRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', (req, res) => {
    try {
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
      const type = String(req.query.type || '').trim();
      const search = String(req.query.search || '').trim().toLowerCase();

      let sql = `
        SELECT i.id, i.customer_id, i.interaction_type, i.interaction_date, i.participants,
          i.subject, i.raw_notes, i.requirements_text, i.objections_text, i.pricing_text,
          i.decisions_text, i.promises_text, i.next_steps_text, i.ai_summary, i.ai_status,
          i.hindsight_status, i.is_demo, i.created_at, cu.company_name
        FROM interactions i
        JOIN customers cu ON cu.id = i.customer_id
        WHERE 1=1
      `;
      const params: unknown[] = [];

      if (customerId) {
        sql += ` AND i.customer_id = ?`;
        params.push(customerId);
      }
      if (type && type !== 'all') {
        sql += ` AND i.interaction_type = ?`;
        params.push(type);
      }
      if (search) {
        sql += ` AND (LOWER(i.subject) LIKE ? OR LOWER(i.raw_notes) LIKE ? OR LOWER(cu.company_name) LIKE ?)`;
        const pat = `%${search}%`;
        params.push(pat, pat, pat);
      }

      sql += ` ORDER BY i.interaction_date DESC, i.id DESC`;
      const rows = db.prepare(sql).all(...params);
      res.json({ interactions: rows });
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch interactions' });
    }
  });

  router.post('/', async (req, res) => {
    try {
      const idempotencyKey = typeof req.headers['idempotency-key'] === 'string'
        ? req.headers['idempotency-key'].trim().slice(0, 200)
        : '';
      if (idempotencyKey) {
        const existing = db.prepare(
          'SELECT response_status, response_json FROM idempotency_records WHERE key = ? AND route = ?'
        ).get(idempotencyKey, 'POST /api/interactions') as { response_status: number; response_json: string } | undefined;
        if (existing) {
          res.status(existing.response_status).json(JSON.parse(existing.response_json));
          return;
        }
      }
      const parsed = InteractionInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid interaction data' });
        return;
      }

      const d = parsed.data;
      const customer = db
        .prepare('SELECT id, company_name, hindsight_bank_id FROM customers WHERE id = ?')
        .get(d.customer_id) as { id: number; company_name: string; hindsight_bank_id: string } | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Selected customer does not exist' });
        return;
      }

      // Always save original interaction first so user input is never lost
      const info = db
        .prepare(`
          INSERT INTO interactions (
            customer_id, interaction_type, interaction_date, participants, subject,
            raw_notes, requirements_text, objections_text, pricing_text, decisions_text,
            promises_text, next_steps_text, ai_status, hindsight_status, is_demo
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', 0)
        `)
        .run(
          d.customer_id,
          d.interaction_type,
          d.interaction_date,
          d.participants,
          d.subject,
          d.raw_notes,
          d.requirements_text,
          d.objections_text,
          d.pricing_text,
          d.decisions_text,
          d.promises_text,
          d.next_steps_text
        );

      const interactionId = Number(info.lastInsertRowid);

      db.prepare(`
        UPDATE customers
        SET last_interaction_at = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(d.interaction_date, d.customer_id);

      const processing = await processInteractionPipeline(db, interactionId, customer, d);
      const saved = db
        .prepare(`SELECT i.id, i.customer_id, i.interaction_type, i.interaction_date, i.participants,
          i.subject, i.raw_notes, i.requirements_text, i.objections_text, i.pricing_text,
          i.decisions_text, i.promises_text, i.next_steps_text, i.ai_summary, i.ai_status,
          i.hindsight_status, i.is_demo, i.created_at, cu.company_name
          FROM interactions i JOIN customers cu ON cu.id = i.customer_id WHERE i.id = ?`)
        .get(interactionId);

      const responseBody = {
        interaction: saved,
        processing: {
          ai: { status: processing.ai.status, extracted: processing.ai.extracted },
          hindsight: { status: processing.hindsight.status },
        },
      };
      if (idempotencyKey) {
        db.prepare(`
          INSERT OR REPLACE INTO idempotency_records (key, route, response_status, response_json)
          VALUES (?, 'POST /api/interactions', 201, ?)
        `).run(idempotencyKey, JSON.stringify(responseBody));
      }
      res.status(201).json(responseBody);
    } catch (err) {
      res.status(500).json({ error: 'Failed to record interaction' });
    }
  });

  router.post('/:id/retry', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const interaction = db.prepare('SELECT * FROM interactions WHERE id = ?').get(id) as
        | (z.infer<typeof InteractionInputSchema> & { id: number })
        | undefined;

      if (!interaction) {
        res.status(404).json({ error: 'Interaction not found' });
        return;
      }

      const customer = db
        .prepare('SELECT id, company_name, hindsight_bank_id FROM customers WHERE id = ?')
        .get(interaction.customer_id) as { id: number; company_name: string; hindsight_bank_id: string } | undefined;

      if (!customer) {
        res.status(404).json({ error: 'Associated customer not found' });
        return;
      }

      const processing = await processInteractionPipeline(db, id, customer, interaction);
      const updated = db
        .prepare(`SELECT i.id, i.customer_id, i.interaction_type, i.interaction_date, i.participants,
          i.subject, i.raw_notes, i.requirements_text, i.objections_text, i.pricing_text,
          i.decisions_text, i.promises_text, i.next_steps_text, i.ai_summary, i.ai_status,
          i.hindsight_status, i.is_demo, i.created_at, cu.company_name
          FROM interactions i JOIN customers cu ON cu.id = i.customer_id WHERE i.id = ?`)
        .get(id);

      res.json({
        interaction: updated,
        processing: {
          ai: { status: processing.ai.status, extracted: processing.ai.extracted },
          hindsight: { status: processing.hindsight.status },
        },
      });
    } catch (err) {
      res.status(500).json({ error: 'Retry failed' });
    }
  });

  return router;
}
