import type { TimeRange } from '../../shared/types/insight.types.js';
import { windowFor } from '../analysis/aggregate.js';
import { writtenBy } from '../analysis/models.js';
import type { ProviderRegistry } from '../analysis/providers/registry.js';
import type { Store } from '../store/types.js';
import type { JobQueue } from './types.js';

/** Calls queued at the same time. Enough to keep Redis busy without sending thousands of commands at once. */
const BATCH = 50;

/**
 * Queues every analyzed call of the range whose insight came from a model
 * other than the active one, so the whole period can be compared with one
 * model. The worker replaces each insight only after the new analysis passed
 * validation, so a call the new model fails on keeps its earlier result.
 * Calls already waiting or running are not queued twice.
 */
export async function reanalyze(store: Store, queue: JobQueue, registry: ProviderRegistry, range: TimeRange): Promise<number> {
  const window = windowFor(range, new Date());
  const [insights, active] = await Promise.all([store.insightsBetween(window.from, window.to), registry.active()]);
  const callIds = insights.filter((insight) => !writtenBy(insight, active)).map((insight) => insight.callId);
  let queued = 0;
  for (let i = 0; i < callIds.length; i += BATCH) {
    const results = await Promise.all(callIds.slice(i, i + BATCH).map((callId) => queue.requeue(callId)));
    queued += results.filter(Boolean).length;
  }
  return queued;
}
