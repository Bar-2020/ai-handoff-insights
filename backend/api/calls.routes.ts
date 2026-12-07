import { Router } from 'express';
import { aiFinished } from '../../shared/taxonomy.js';
import type { CallDetail, CallListItem, CallsResponse, ProviderTally } from '../../shared/types/api.types.js';
import { UNKNOWN_AGENT, windowFor } from '../analysis/aggregate.js';
import type { JobQueue } from '../jobs/types.js';
import { redactTranscript } from '../privacy/redact.js';
import type { Store } from '../store/types.js';
import { callsQuery } from './params.js';

/** Analyzed calls per provider, so the dashboard can offer a filter with counts. */
function tallyProviders(items: CallListItem[]): ProviderTally[] {
  const counts = new Map<string, number>();
  for (const { provider } of items) if (provider) counts.set(provider, (counts.get(provider) ?? 0) + 1);
  return [...counts].map(([provider, calls]) => ({ provider, calls })).sort((a, b) => b.calls - a.calls || a.provider.localeCompare(b.provider));
}

export function callsRoutes(store: Store, queue: JobQueue): Router {
  const router = Router();

  /** Calls the AI did not finish, newest first, optionally only one reason, one agent or one analysis provider. */
  router.get('/calls', async (req, res) => {
    const parsed = callsQuery.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: 'invalid query', issues: parsed.error.issues });
    const { range, agent, category, provider, limit } = parsed.data;
    const window = windowFor(range, new Date());
    const [calls, insights] = await Promise.all([store.callsBetween(window.from, window.to), store.insightsBetween(window.from, window.to)]);
    const insightById = new Map(insights.map((i) => [i.callId, i]));
    const inScope: CallListItem[] = calls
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
          provider: insight?.provider ?? null,
          model: insight?.model ?? null,
          analyzedAt: insight?.analyzedAt ?? null,
        };
      })
      .filter((item) => !category || item.category === category);
    const items = inScope.filter((item) => !provider || item.provider === provider).reverse().slice(0, limit);
    const body: CallsResponse = { calls: items, providers: tallyProviders(inScope) };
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
