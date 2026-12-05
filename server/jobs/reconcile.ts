import type { Store } from '../store/types.js';
import type { JobQueue } from './types.js';

/**
 * The call is saved in Postgres and the job in Redis, so a crash between the
 * two can leave a call with no job. This sweep queues every complete call
 * that has no insight yet. The job id is the call id, so calls that already
 * have a job are not queued twice.
 *
 * It pages through every such call. Calls whose job failed also have no
 * insight, so reading only the first page could miss newer calls forever.
 */
export async function reconcile(store: Store, queue: JobQueue, pageSize = 500): Promise<number> {
  let queued = 0;
  let after: string | undefined;
  for (;;) {
    const page = await store.callsAwaitingAnalysis(pageSize, after);
    for (const callId of page) {
      if (await queue.enqueue(callId)) queued += 1;
    }
    if (page.length < pageSize) return queued;
    after = page[page.length - 1];
  }
}
