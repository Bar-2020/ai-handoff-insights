import type { Store } from '../store/types.js';
import type { JobQueue } from './types.js';

/**
 * The call is saved in Postgres and the job in Redis, so a crash between the
 * two can leave a call with no job. This sweep queues every complete call
 * that has no insight yet. The job id is the call id, so calls that already
 * have a job are not queued twice.
 */
export async function reconcile(store: Store, queue: JobQueue, limit = 500): Promise<number> {
  let queued = 0;
  for (const callId of await store.callsAwaitingAnalysis(limit)) {
    if (await queue.enqueue(callId)) queued += 1;
  }
  return queued;
}
