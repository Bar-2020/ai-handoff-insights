import { describe, expect, it } from 'vitest';
import { Ingest } from '../../../server/jobs/enqueue.js';
import { MemoryQueue } from '../../../server/jobs/memoryQueue.js';
import { reconcile } from '../../../server/jobs/reconcile.js';
import { MemoryStore } from '../../../server/store/memoryStore.js';
import { makeCall, makeTranscript } from '../../helpers/factories.js';

function setup() {
  const store = new MemoryStore();
  const queue = new MemoryQueue();
  return { store, queue, ingest: new Ingest(store, queue) };
}

describe('Ingest', () => {
  it('queues a failed call once both halves arrived, in either order', async () => {
    const a = setup();
    expect((await a.ingest.call(makeCall())).queued).toBe(false);
    expect((await a.ingest.transcript(makeTranscript())).queued).toBe(true);

    const b = setup();
    expect((await b.ingest.transcript(makeTranscript())).queued).toBe(false);
    expect((await b.ingest.call(makeCall())).queued).toBe(true);
  });

  it('creates exactly one job per call when records are resent', async () => {
    const { ingest, queue } = setup();
    await ingest.call(makeCall());
    await ingest.transcript(makeTranscript());
    await ingest.call(makeCall());
    await ingest.transcript(makeTranscript());
    expect(await queue.counts()).toEqual({ pending: 1, processing: 0, done: 0, failed: 0 });
  });

  it('never queues calls the AI finished', async () => {
    const { ingest, queue } = setup();
    await ingest.call(makeCall({ outcome: 'resolved' }));
    await ingest.transcript(makeTranscript());
    expect((await queue.counts()).pending).toBe(0);
  });
});

describe('reconcile', () => {
  it('queues complete calls that lost their job', async () => {
    const { store, queue } = setup();
    // Saved straight to the store, as if the app crashed before queuing.
    await store.upsertCall(makeCall());
    await store.upsertTranscript(makeTranscript());
    expect(await reconcile(store, queue)).toBe(1);
    expect(await reconcile(store, queue)).toBe(0);
  });
});
