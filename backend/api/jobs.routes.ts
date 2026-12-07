import { Router } from 'express';
import type { JobsResponse } from '../../shared/types/api.types.js';
import type { JobQueue } from '../jobs/types.js';

export function jobsRoutes(queue: JobQueue): Router {
  const router = Router();

  router.get('/jobs', async (_req, res) => {
    const [counts, failed] = await Promise.all([queue.counts(), queue.failed(50)]);
    const body: JobsResponse = { counts, failed };
    res.json(body);
  });

  /** "Retry" on the dashboard: a failed job goes back in line with fresh attempts. */
  router.post('/jobs/:callId/retry', async (req, res) => {
    const retried = await queue.retry(req.params.callId);
    res.status(retried ? 200 : 409).json({ retried });
  });

  return router;
}
