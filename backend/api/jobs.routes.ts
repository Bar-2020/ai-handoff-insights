import { Router } from 'express';
import type { JobsResponse, RetryFailedResponse } from '../../shared/types/api.types.js';
import type { JobQueue } from '../jobs/types.js';

/** Jobs listed per state. The counts say how many there are in all. */
const LISTED = 50;

export function jobsRoutes(queue: JobQueue): Router {
  const router = Router();

  router.get('/jobs', async (_req, res) => {
    const [counts, failed, waiting] = await Promise.all([queue.counts(), queue.failed(LISTED), queue.waiting(LISTED)]);
    const body: JobsResponse = { counts, failed, waiting };
    res.json(body);
  });

  /** "Re-analyze all failed" on the dashboard: every failed job goes back in line with fresh attempts, not only the ones listed. */
  router.post('/jobs/retry-failed', async (_req, res) => {
    const body: RetryFailedResponse = { retried: await queue.retryFailed() };
    res.json(body);
  });

  /** "Retry" on the dashboard: a failed job goes back in line with fresh attempts. */
  router.post('/jobs/:callId/retry', async (req, res) => {
    const retried = await queue.retry(req.params.callId);
    res.status(retried ? 200 : 409).json({ retried });
  });

  return router;
}
