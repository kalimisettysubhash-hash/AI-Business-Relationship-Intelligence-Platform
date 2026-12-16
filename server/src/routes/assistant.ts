import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { recallCustomerMemories } from '../services/hindsightService.js';
import { answerQuestionWithLlm } from '../services/llmService.js';
import { syncOverdueCommitments } from '../services/intelligenceService.js';

const AskSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question'),
  customer_id: z.coerce.number().int().positive().nullable().optional().default(null),
});

export function createAssistantRouter(db: Database.Database): Router {
  const router = Router();

  router.post('/ask', async (req, res) => {
    try {
      syncOverdueCommitments(db);
      const parsed = AskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question' });
        return;
      }

      const { question, customer_id } = parsed.data;
      let targetCustomerId = customer_id;

      // If no customer explicitly selected, check if the question mentions a specific company name
      const allCustomers = db.prepare('SELECT id, company_name, hindsight_bank_id, relationship_status, health_score, contact_person FROM customers').all() as Array<{
        id: number;
        company_name: string;
        hindsight_bank_id: string;
        relationship_status: string;
        health_score: number;
        contact_person: string;
      }>;

      if (!targetCustomerId) {
        const lowerQ = question.toLowerCase();
        const matched = allCustomers.find((c) => {
          const firstWord = c.company_name.toLowerCase().split(/\s+/)[0];
          return lowerQ.includes(c.company_name.toLowerCase()) || (firstWord.length > 3 && lowerQ.includes(firstWord));
        });
        if (matched) targetCustomerId = matched.id;
      }

      const sections: string[] = [];
      const sources: Array<{ type: string; label: string }> = [];
      let memoryMode: 'cloud' | 'local' | 'demo' = 'demo';

      if (targetCustomerId) {
        // Strictly scoped to this single customer to prevent cross-customer memory leakage
        const cu = allCustomers.find((c) => c.id === targetCustomerId);
        if (!cu) {
          res.status(404).json({ error: 'Selected customer not found' });
          return;
        }

        const interactions = db
          .prepare('SELECT interaction_date, interaction_type, subject, ai_summary, raw_notes FROM interactions WHERE customer_id = ? ORDER BY interaction_date DESC LIMIT 5')
          .all(cu.id) as Array<{ interaction_date: string; interaction_type: string; subject: string; ai_summary: string; raw_notes: string }>;

        const facts = db
          .prepare('SELECT category, content FROM extracted_facts WHERE customer_id = ? ORDER BY id DESC LIMIT 20')
          .all(cu.id) as Array<{ category: string; content: string }>;

        const commitments = db
          .prepare('SELECT title, status, due_date, responsible_person, priority FROM commitments WHERE customer_id = ? ORDER BY due_date ASC NULLS LAST')
          .all(cu.id) as Array<{ title: string; status: string; due_date: string | null; responsible_person: string; priority: string }>;

        const recalled = await recallCustomerMemories(db, {
          customerId: cu.id,
          bankId: cu.hindsight_bank_id,
          query: question,
          limit: 8,
        });
        memoryMode = recalled.mode;

        sections.push(`Customer: ${cu.company_name} (Contact: ${cu.contact_person}, Status: ${cu.relationship_status}, Health: ${cu.health_score}/100)`);
        if (recalled.memories.length > 0) {
          sections.push(
            `Hindsight Recalled Memories (${recalled.isDemo ? 'Demo Store' : recalled.mode}):\n` +
              recalled.memories.map((m) => `- [${m.type}] ${m.text}`).join('\n')
          );
          sources.push({ type: 'memory', label: `${recalled.memories.length} memory item(s) (${recalled.isDemo ? 'Demo' : 'Hindsight'})` });
        }
        if (facts.length > 0) {
          sections.push('Extracted Facts:\n' + facts.map((f) => `- [${f.category}] ${f.content}`).join('\n'));
          sources.push({ type: 'facts', label: `${facts.length} extracted fact(s)` });
        }
        if (commitments.length > 0) {
          sections.push(
            'Commitments:\n' +
              commitments.map((c) => `- ${c.title} | Status: ${c.status} | Owner: ${c.responsible_person} | Due: ${c.due_date || 'Unspecified'}`).join('\n')
          );
          sources.push({ type: 'commitments', label: `${commitments.length} commitment(s)` });
        }
        if (interactions.length > 0) {
          sections.push(
            'Recent Interactions:\n' +
              interactions.map((i) => `- [${i.interaction_date.split('T')[0]}] ${i.subject}: ${i.ai_summary || i.raw_notes.slice(0, 160)}`).join('\n')
          );
          sources.push({ type: 'interactions', label: `${interactions.length} interaction(s)` });
        }

        const llmReply = await answerQuestionWithLlm(db, {
          question,
          customerName: cu.company_name,
          groundedContext: sections.join('\n\n'),
        });

        res.json({
          answer: llmReply.answer,
          mode: llmReply.mode,
          memoryMode,
          scopedCustomer: { id: cu.id, company_name: cu.company_name },
          sources,
          error: llmReply.error || null,
        });
        return;
      }

      // Portfolio-wide query (e.g., "Which customers have overdue follow-ups?")
      const overdue = db
        .prepare(`
          SELECT cm.title, cm.due_date, cm.responsible_person, cu.company_name
          FROM commitments cm
          JOIN customers cu ON cu.id = cm.customer_id
          WHERE cm.status = 'overdue'
          ORDER BY cm.due_date ASC
        `)
        .all() as Array<{ title: string; due_date: string | null; responsible_person: string; company_name: string }>;

      const pending = db
        .prepare(`
          SELECT cm.title, cm.due_date, cm.responsible_person, cu.company_name
          FROM commitments cm
          JOIN customers cu ON cu.id = cm.customer_id
          WHERE cm.status IN ('pending', 'in_progress')
          ORDER BY cm.due_date ASC NULLS LAST
          LIMIT 10
        `)
        .all() as Array<{ title: string; due_date: string | null; responsible_person: string; company_name: string }>;

      sections.push(
        'Portfolio Overview:\n' +
          allCustomers.map((c) => `- ${c.company_name}: Status=${c.relationship_status}, Health=${c.health_score}/100`).join('\n')
      );
      if (overdue.length > 0) {
        sections.push(
          'Overdue Commitments:\n' +
            overdue.map((o) => `- ${o.company_name}: "${o.title}" (Owner: ${o.responsible_person}, Due: ${o.due_date || 'Unspecified'})`).join('\n')
        );
      }
      if (pending.length > 0) {
        sections.push(
          'Pending Commitments:\n' +
            pending.map((p) => `- ${p.company_name}: "${p.title}" (Owner: ${p.responsible_person}, Due: ${p.due_date || 'Unspecified'})`).join('\n')
        );
      }

      sources.push({ type: 'portfolio', label: `${allCustomers.length} customer(s), ${overdue.length} overdue, ${pending.length} pending` });

      const llmReply = await answerQuestionWithLlm(db, {
        question,
        groundedContext: sections.join('\n\n'),
      });

      res.json({
        answer: llmReply.answer,
        mode: llmReply.mode,
        memoryMode,
        scopedCustomer: null,
        sources,
        error: llmReply.error || null,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Assistant request failed' });
    }
  });

  return router;
}
