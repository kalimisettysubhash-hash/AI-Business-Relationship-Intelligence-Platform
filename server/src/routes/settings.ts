import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { getHindsightConnectionStatus } from '../services/hindsightService.js';
import { getEffectiveLlmConfig } from '../services/llmService.js';
import { seedDatabase } from '../db/seed.js';
import { requireAdmin } from '../auth.js';
import { validateApprovedHttpUrl } from '../services/urlSafety.js';

const UpdateSettingsSchema = z.object({
  groq_model: z.string().trim().min(1).optional(),
  hindsight_mode: z.enum(['cloud', 'local', 'demo']).optional(),
  hindsight_api_url: z.string().trim().url().optional(),
  user_name: z.string().trim().min(1).optional(),
  user_role: z.string().trim().min(1).optional(),
});

export function createSettingsRouter(db: Database.Database): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get('/', async (_req, res) => {
    try {
      const hindsight = await getHindsightConnectionStatus(db);
      const llm = getEffectiveLlmConfig(db);
      const user = db.prepare('SELECT id, name, email, role, avatar_initials FROM users LIMIT 1').get();

      res.json({
        hindsight,
        llm,
        user,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load settings' });
    }
  });

  router.put('/', requireAdmin, async (req, res) => {
    try {
      const parsed = UpdateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings' });
        return;
      }
      const d = parsed.data;
      if (d.hindsight_api_url) {
        const urlCheck = validateApprovedHttpUrl(d.hindsight_api_url);
        if (!urlCheck.ok) {
          res.status(400).json({ error: urlCheck.error });
          return;
        }
      }
      const upsert = db.prepare(`
        INSERT INTO app_settings (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `);

      if (d.groq_model) upsert.run('groq_model', d.groq_model);
      if (d.hindsight_mode) upsert.run('hindsight_mode', d.hindsight_mode);
      if (d.hindsight_api_url) upsert.run('hindsight_api_url', d.hindsight_api_url);

      if (d.user_name || d.user_role) {
        const initials = d.user_name
          ? d.user_name
              .split(/\s+/)
              .map((p) => p[0]?.toUpperCase() || '')
              .join('')
              .slice(0, 2)
          : undefined;
        db.prepare(`
          UPDATE users SET
            name = COALESCE(?, name),
            role = COALESCE(?, role),
            avatar_initials = COALESCE(?, avatar_initials)
          WHERE id = (SELECT id FROM users LIMIT 1)
        `).run(d.user_name ?? null, d.user_role ?? null, initials ?? null);
      }

      const hindsight = await getHindsightConnectionStatus(db);
      const llm = getEffectiveLlmConfig(db);
      const user = db.prepare('SELECT id, name, email, role, avatar_initials FROM users LIMIT 1').get();

      res.json({ hindsight, llm, user, saved: true });
    } catch {
      res.status(500).json({ error: 'Failed to save settings' });
    }
  });

  router.post('/reset-demo', requireAdmin, (_req, res) => {
    try {
      const realCustomers = db.prepare('SELECT COUNT(*) AS count FROM customers WHERE is_demo = 0').get() as { count: number };
      if (realCustomers.count > 0) {
        res.status(409).json({ error: 'Demo reset is unavailable while real customer records exist.' });
        return;
      }
      const result = seedDatabase(db, true);
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Failed to reset demo data' });
    }
  });

  return router;
}
