import { Router } from 'express';
import type Database from 'better-sqlite3';
import { generateDataBackedInsights } from '../services/intelligenceService.js';

export function createInsightsRouter(db: Database.Database): Router {
  const router = Router();

  router.get('/', (req, res) => {
    try {
      const severity = String(req.query.severity || '').trim();
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;

      let insights = generateDataBackedInsights(db);
      if (severity && severity !== 'all') {
        insights = insights.filter((i) => i.severity === severity);
      }
      if (customerId) {
        insights = insights.filter((i) => i.customer_id === customerId);
      }

      res.json({ insights });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to compute insights' });
    }
  });

  return router;
}
