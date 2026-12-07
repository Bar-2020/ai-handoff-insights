import express, { Router } from 'express';
import type { AnalysisResponse, ReanalyzeResponse } from '../../shared/types/api.types.js';
import { windowFor } from '../analysis/aggregate.js';
import { tallyModels, writtenBy } from '../analysis/models.js';
import type { ProviderRegistry } from '../analysis/providers/registry.js';
import { reanalyze } from '../jobs/reanalyze.js';
import type { JobQueue } from '../jobs/types.js';
import type { Store } from '../store/types.js';
import { rangeQuery } from './params.js';

export function analysisRoutes(store: Store, queue: JobQueue, registry: ProviderRegistry): Router {
  const router = Router();

  /** Which models analyzed the calls of a range, how many of them the active model has not analyzed, and whether jobs are still running. */
  router.get('/analysis', async (req, res) => {
    const parsed = rangeQuery.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid query', issues: parsed.error.issues });
    const { range } = parsed.data;
    const window = windowFor(range, new Date());
    const [insights, active, counts] = await Promise.all([store.insightsBetween(window.from, window.to), registry.active(), queue.counts()]);
    const body: AnalysisResponse = {
      range,
      active: { provider: active.id, model: active.model },
      models: tallyModels(insights),
      outdated: insights.filter((insight) => !writtenBy(insight, active)).length,
      inLine: counts.pending + counts.processing,
    };
    res.json(body);
  });

  /** "Re-analyze": analyze the range again with the active model. Progress shows in the job counts. */
  router.post('/analysis/reanalyze', express.json(), async (req, res) => {
    const parsed = rangeQuery.safeParse(req.body ?? {});
    if (!parsed.success) return void res.status(400).json({ error: 'body must be {"range": "24h" | "7d" | "30d"}' });
    const body: ReanalyzeResponse = { queued: await reanalyze(store, queue, registry, parsed.data.range) };
    res.json(body);
  });

  return router;
}
