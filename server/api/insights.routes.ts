import { Router } from 'express';
import { CALL_OUTCOMES } from '../../shared/taxonomy.js';
import type { InsightsResponse, LiveMinute, StatsResponse } from '../../shared/types/api.types.js';
import type { CallOutcome } from '../../shared/types/call.types.js';
import { aggregate, windowFor } from '../analysis/aggregate.js';
import { summaryKey } from '../analysis/summaryScheduler.js';
import type { JobQueue } from '../jobs/types.js';
import type { Store } from '../store/types.js';
import { filterQuery } from './params.js';
import type { SummaryControl } from './types.js';

const LIVE_MINUTES = 30;

export function insightsRoutes(store: Store, queue: JobQueue, summaries: SummaryControl): Router {
  const router = Router();

  router.get('/insights', async (req, res) => {
    const parsed = filterQuery.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid query', issues: parsed.error.issues });
    const { range, agent } = parsed.data;
    const now = new Date();
    const window = windowFor(range, now);
    const [calls, insights, previousCalls, previousInsights, agentModels, summary] = await Promise.all([
      store.callsBetween(window.from, window.to),
      store.insightsBetween(window.from, window.to),
      store.callsBetween(window.previousFrom, window.from),
      store.insightsBetween(window.previousFrom, window.from),
      store.agentModels(),
      store.getSummary(summaryKey(range, agent)),
    ]);
    const body: InsightsResponse = {
      ...aggregate({ range, agent, now, current: { calls, insights }, previous: { calls: previousCalls, insights: previousInsights }, agentModels }),
      nextSummaryAt: summaries.nextRunAt?.toISOString() ?? null,
      summary: summary ? (({ signature: _signature, ...rest }) => rest)(summary) : null,
    };
    res.json(body);
  });

  router.post('/summary/refresh', async (_req, res) => {
    const refreshed = await summaries.refreshAll();
    res.status(refreshed ? 200 : 409).json({ refreshed });
  });

  /** Calls that ended in the last 30 minutes, per minute and outcome, plus queue counts. */
  router.get('/stats', async (_req, res) => {
    const now = Date.now();
    const since = now - LIVE_MINUTES * 60_000;
    // Live calls can be long, so look back further by start time and filter by end time.
    const calls = (await store.callsBetween(new Date(since - 60 * 60_000), new Date(now))).filter(
      (call) => Date.parse(call.endedAt) >= since,
    );
    const firstMinute = Math.floor(since / 60_000) * 60_000;
    const perMinute: LiveMinute[] = Array.from({ length: LIVE_MINUTES + 1 }, (_, i) => ({
      minute: new Date(firstMinute + i * 60_000).toISOString(),
      counts: Object.fromEntries(CALL_OUTCOMES.map((o) => [o, 0])) as Record<CallOutcome, number>,
    }));
    const byPbx = { freeswitch: 0, asterisk: 0 };
    for (const call of calls) {
      const slot = perMinute[Math.floor((Date.parse(call.endedAt) - firstMinute) / 60_000)];
      if (slot) slot.counts[call.outcome] += 1;
      byPbx[call.pbx] += 1;
    }
    const body: StatsResponse = { windowMinutes: LIVE_MINUTES, perMinute, byPbx, jobs: await queue.counts() };
    res.json(body);
  });

  return router;
}
