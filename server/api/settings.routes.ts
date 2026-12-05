import express, { Router } from 'express';
import { z } from 'zod';
import type { ProviderSettings } from '../../shared/types/api.types.js';
import type { ProviderRegistry } from '../analysis/providers/registry.js';

export function settingsRoutes(registry: ProviderRegistry): Router {
  const router = Router();

  router.get('/settings/provider', async (_req, res) => {
    const body: ProviderSettings = { active: await registry.activeId(), options: registry.options() };
    res.json(body);
  });

  /** Applies to the next job each worker picks up, and to the next summary. */
  router.put('/settings/provider', express.json(), async (req, res) => {
    const parsed = z.object({ id: z.string() }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: 'body must be {"id": "<provider>"}' });
    try {
      await registry.setActive(parsed.data.id);
    } catch (error) {
      return void res.status(400).json({ error: (error as Error).message });
    }
    const body: ProviderSettings = { active: await registry.activeId(), options: registry.options() };
    res.json(body);
  });

  return router;
}
