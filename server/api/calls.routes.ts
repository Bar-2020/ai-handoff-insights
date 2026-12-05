import { Router } from 'express';
import { aiFinished } from '../../shared/taxonomy.js';
import type { CallDetail, CallListItem, CallsResponse } from '../../shared/types/api.types.js';
import { UNKNOWN_AGENT, windowFor } from '../analysis/aggregate.js';
import type { JobQueue } from '../jobs/types.js';
import { redactTranscript } from '../privacy/redact.js';
import type { Store } from '../store/types.js';
import { filterQuery } from './params.js';

export function callsRoutes(store: Store, queue: JobQueue): Router {
  const router = Router();

  /** Calls the AI did not finish, newest first, optionally only one reason or one agent. */
  router.get('/calls', async (req, res) => {
    const parsed = filterQuery.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid query', issues: parsed.error.issues });
    const { range, agent, category, limit } = parsed.data;
    const window = windowFor(range, new Date());
    const [calls, insights] = await Promise.all([store.callsBetween(window.from, window.to), store.insightsBetween(window.from, window.to)]);
    const insightById = new Map(insights.map((i) => [i.callId, i]));
    const items: CallListItem[] = calls
      .filter((call) => !aiFinished(call.outcome) && (!agent || (call.agentId ?? UNKNOWN_AGENT) === agent))
      .map((call) => {
        const insight = insightById.get(call.callId);
        return {
          callId: call.callId,
          pbx: call.pbx,
          agentId: call.agentId,
          startedAt: call.startedAt,
          outcome: call.outcome,
          language: insight?.language ?? null,
          category: insight?.category ?? null,
          topic: insight?.topic ?? null,
          evidenceQuote: insight?.evidenceQuote ?? null,
        };
      })
      .filter((item) => !category || item.category === category)
      .reverse()
      .slice(0, limit);
    const body: CallsResponse = { calls: items };
    res.json(body);
  });

  router.get('/calls/:callId', async (req, res) => {
    const { callId } = req.params;
    const [call, transcript, insight, job] = await Promise.all([
      store.getCall(callId),
      store.getTranscript(callId),
      store.getInsight(callId),
      queue.get(callId),
    ]);
    if (!call) return void res.status(404).json({ error: 'call not found' });
    // The dashboard shows the same redacted text the model saw.
    const body: CallDetail = { call, transcript: transcript ? redactTranscript(transcript) : null, insight, job };
    res.json(body);
  });

  return router;
}
