import { Router } from 'express';
import type Database from 'better-sqlite3';
import { generateDataBackedInsights, syncOverdueCommitments } from '../services/intelligenceService.js';
import { getHindsightConnectionStatus } from '../services/hindsightService.js';
import { getEffectiveLlmConfig } from '../services/llmService.js';

export function createDashboardRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      syncOverdueCommitments(db);

      const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
      const activeRelationships = (
        db.prepare("SELECT COUNT(*) as c FROM customers WHERE relationship_status IN ('active', 'expanding')").get() as { c: number }
      ).c;
      const pendingCommitments = (
        db.prepare("SELECT COUNT(*) as c FROM commitments WHERE status IN ('pending', 'in_progress')").get() as { c: number }
      ).c;
      const overdueCommitments = (
        db.prepare("SELECT COUNT(*) as c FROM commitments WHERE status = 'overdue'").get() as { c: number }
      ).c;
      const interactionsRecorded = (db.prepare('SELECT COUNT(*) as c FROM interactions').get() as { c: number }).c;
      const highRiskRelationships = (
        db.prepare("SELECT COUNT(*) as c FROM customers WHERE relationship_status = 'at_risk' OR health_score < 60").get() as { c: number }
      ).c;

      const customerHealthChart = db
        .prepare(`
          SELECT c.id, c.company_name as name, c.health_score as healthScore, c.relationship_status as status,
                 COUNT(i.id) as interactions
          FROM customers c
          LEFT JOIN interactions i ON i.customer_id = c.id
          GROUP BY c.id
          ORDER BY c.health_score DESC
        `)
        .all();

      const pendingCommitmentsList = db
        .prepare(`
          SELECT cm.*, cu.company_name
          FROM commitments cm
          JOIN customers cu ON cu.id = cm.customer_id
          WHERE cm.status IN ('pending', 'in_progress', 'overdue')
          ORDER BY CASE cm.status WHEN 'overdue' THEN 0 ELSE 1 END, cm.due_date ASC NULLS LAST
          LIMIT 8
        `)
        .all();

      const recentInteractions = db
        .prepare(`
          SELECT i.*, cu.company_name
          FROM interactions i
          JOIN customers cu ON cu.id = i.customer_id
          ORDER BY i.interaction_date DESC, i.id DESC
          LIMIT 6
        `)
        .all();

      const insights = generateDataBackedInsights(db).slice(0, 5);
      const hindsightStatus = await getHindsightConnectionStatus(db);
      const llmStatus = getEffectiveLlmConfig(db);

      res.json({
        metrics: {
          totalCustomers,
          activeRelationships,
          pendingCommitments,
          overdueCommitments,
          interactionsRecorded,
          highRiskRelationships,
        },
        customerHealthChart,
        pendingCommitments: pendingCommitmentsList,
        recentInteractions,
        insights,
        systemStatus: {
          hindsight: hindsightStatus,
          llm: llmStatus,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard' });
    }
  });

  return router;
}
