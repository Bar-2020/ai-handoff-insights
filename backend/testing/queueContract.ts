import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockProvider } from '../analysis/providers/mock.js';
import { ProviderRegistry } from '../analysis/providers/registry.js';
import type { InsightProvider } from '../analysis/providers/types.js';
import { Ingest } from '../jobs/enqueue.js';
import { startAnalysisWorker } from '../jobs/jobRunner.js';
import { PermanentJobError, type JobQueue, type RetryPolicy } from '../jobs/types.js';
import { MemoryStore } from '../store/memoryStore.js';
import { makeCall, makeTranscript } from './factories.js';

const FAST_RETRY = { attempts: 3, backoffMs: 10 };

async function seed(ingest: Ingest, count: number) {
  for (let i = 0; i < count; i++) {
    await ingest.call(makeCall({ nativeId: `call-${i}` }));
    await ingest.transcript(makeTranscript({ nativeId: `call-${i}` }));
  }
}

/** Counts provider calls and can fail on demand. */
function countingProvider(failTimes = 0) {
  const seen = new Map<string, number>();
  let failures = 0;
  const mock = new MockProvider();
  const provider: InsightProvider = {
    id: 'mock',
    label: 'counting',
    model: 'rules-v1',
    isConfigured: () => true,
    summarize: (input) => mock.summarize(input),
    analyzeCall: async (input) => {
      seen.set(input.callId, (seen.get(input.callId) ?? 0) + 1);
      await new Promise((resolve) => setTimeout(resolve, 2));
      if (failures < failTimes) {
        failures += 1;
        throw new Error('provider timeout');
      }
      return mock.analyzeCall(input);
    },
  };
  return { provider, seen };
}

export type QueueFactory = (policy: RetryPolicy) => Promise<JobQueue>;

/** Behavior every JobQueue must have, checked through the real analysis worker. */
export function describeQueueContract(name: string, createQueue: QueueFactory): void {
  const open: JobQueue[] = [];
  afterEach(async () => {
    await Promise.all(open.splice(0).map((queue) => queue.close()));
  });

  async function newQueue() {
    const queue = await createQueue(FAST_RETRY);
    open.push(queue);
    return queue;
  }

  async function setup(provider: InsightProvider) {
    const store = new MemoryStore();
    const queue = await newQueue();
    const registry = new ProviderRegistry([provider], store, 'mock');
    return { store, queue, registry, ingest: new Ingest(store, queue) };
  }

  describe(`${name}: analysis workers`, () => {
    it('3 workers on 50 jobs: every call analyzed exactly once', async () => {
      const { provider, seen } = countingProvider();
      const deps = await setup(provider);
      for (let i = 0; i < 3; i++) startAnalysisWorker({ ...deps, concurrency: 4 });
      await seed(deps.ingest, 50);

      await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(50));
      expect(seen.size).toBe(50);
      expect([...seen.values()].every((n) => n === 1)).toBe(true);
      expect((await deps.store.insightsBetween(new Date(0), new Date('2100-01-01'))).length).toBe(50);
    });

    it('picks up jobs queued while it is idle, without polling', async () => {
      const { provider } = countingProvider();
      const deps = await setup(provider);
      startAnalysisWorker({ ...deps, concurrency: 1 });
      await seed(deps.ingest, 1);
      await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(1));
    });

    it('retries a failing provider, then succeeds', async () => {
      const { provider, seen } = countingProvider(2);
      const deps = await setup(provider);
      startAnalysisWorker({ ...deps, concurrency: 1 });
      await seed(deps.ingest, 1);
      await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(1));
      expect(seen.get('freeswitch:call-0')).toBe(3);
    });

    it('marks the job failed after 3 attempts, keeps the error, and allows a manual retry', async () => {
      const { provider, seen } = countingProvider(3);
      const deps = await setup(provider);
      startAnalysisWorker({ ...deps, concurrency: 1 });
      await seed(deps.ingest, 1);

      await vi.waitFor(async () => expect((await deps.queue.counts()).failed).toBe(1));
      expect(await deps.queue.failed()).toEqual([
        expect.objectContaining({ callId: 'freeswitch:call-0', attempts: 3, error: 'provider timeout' }),
      ]);
      expect(await deps.store.getInsight('freeswitch:call-0')).toBeNull();

      expect(await deps.queue.retry('freeswitch:call-0')).toBe(true);
      await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(1));
      expect(seen.get('freeswitch:call-0')).toBe(4);
    });

    it('does not retry permanent errors', async () => {
      const queue = await newQueue();
      let tries = 0;
      queue.startWorker(
        async () => {
          tries += 1;
          throw new PermanentJobError('call was deleted');
        },
        { concurrency: 1 },
      );
      await queue.enqueue('x');
      await vi.waitFor(async () => expect((await queue.counts()).failed).toBe(1));
      expect(tries).toBe(1);
    });
  });

  describe(`${name}: waiting`, () => {
    it('lists jobs no worker has taken, next in line first, and respects the limit', async () => {
      const queue = await newQueue();
      for (const id of ['a', 'b', 'c', 'd']) await queue.enqueue(`freeswitch:${id}`);
      const all = await queue.waiting();
      expect(all.map((job) => job.callId)).toEqual(['freeswitch:a', 'freeswitch:b', 'freeswitch:c', 'freeswitch:d']);
      expect(all[0]).toMatchObject({ status: 'pending', attempts: 0, error: null });
      expect((await queue.waiting(2)).map((job) => job.callId)).toEqual(['freeswitch:a', 'freeswitch:b']);
      expect((await queue.counts()).pending).toBe(4);
    });

    it('does not list running, finished or failed jobs', async () => {
      const queue = await newQueue();
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      queue.startWorker(
        async (callId) => {
          if (callId === 'freeswitch:bad') throw new PermanentJobError('no such call');
          if (callId === 'freeswitch:slow') await gate;
        },
        { concurrency: 1 },
      );
      await queue.enqueue('freeswitch:bad');
      await vi.waitFor(async () => expect((await queue.counts()).failed).toBe(1));
      await queue.enqueue('freeswitch:slow');
      await vi.waitFor(async () => expect((await queue.counts()).processing).toBe(1));
      await queue.enqueue('freeswitch:next');

      expect((await queue.waiting()).map((job) => job.callId)).toEqual(['freeswitch:next']);
      release();
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(2));
      expect(await queue.waiting()).toEqual([]);
    });

    it('shows a job that failed an attempt and waits to retry, with the attempts used and the error', async () => {
      // A long delay, so the job stays in the retry wait while it is read.
      const queue = await createQueue({ attempts: 3, backoffMs: 60_000 });
      open.push(queue);
      queue.startWorker(async () => { throw new Error('provider timeout'); }, { concurrency: 1 });
      await queue.enqueue('freeswitch:a');
      await vi.waitFor(async () => expect(await queue.waiting()).toEqual([expect.objectContaining({ callId: 'freeswitch:a', status: 'pending', attempts: 1, error: 'provider timeout' })]));
      expect(await queue.counts()).toMatchObject({ pending: 1, failed: 0 });
    });
  });

  describe(`${name}: retryFailed`, () => {
    /** A worker that fails every job with a permanent error until it is told it is healthy. */
    async function flakyWorker() {
      const queue = await newQueue();
      const state = { healthy: false };
      const runs = new Map<string, number>();
      queue.startWorker(
        async (callId) => {
          runs.set(callId, (runs.get(callId) ?? 0) + 1);
          if (!state.healthy) throw new PermanentJobError('quota exceeded');
        },
        { concurrency: 8 },
      );
      return { queue, state, runs };
    }

    it('puts every failed job back in line, more than one page of them', async () => {
      const { queue, state, runs } = await flakyWorker();
      const total = 230;
      for (let i = 0; i < total; i++) await queue.enqueue(`freeswitch:${i}`);
      await queue.enqueue('freeswitch:ok-later');
      await vi.waitFor(async () => expect((await queue.counts()).failed).toBe(total + 1), { timeout: 10_000 });

      state.healthy = true;
      expect(await queue.retryFailed()).toBe(total + 1);
      await vi.waitFor(async () => expect(await queue.counts()).toEqual({ pending: 0, processing: 0, done: total + 1, failed: 0 }), {
        timeout: 10_000,
      });
      expect([...runs.values()].every((n) => n === 2)).toBe(true);
    });

    it('gives each job fresh attempts and leaves finished and waiting jobs alone', async () => {
      const queue = await newQueue();
      let healthy = false;
      const runs = new Map<string, number>();
      queue.startWorker(
        async (callId) => {
          runs.set(callId, (runs.get(callId) ?? 0) + 1);
          if (callId === 'freeswitch:fine') return;
          if (!healthy) throw new Error('provider timeout');
        },
        { concurrency: 2 },
      );
      await queue.enqueue('freeswitch:fine');
      await queue.enqueue('freeswitch:bad');
      await vi.waitFor(async () => expect(await queue.counts()).toMatchObject({ done: 1, failed: 1 }));
      expect(runs.get('freeswitch:bad')).toBe(3);

      healthy = true;
      expect(await queue.retryFailed()).toBe(1);
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(2));
      expect(runs.get('freeswitch:bad')).toBe(4);
      expect(runs.get('freeswitch:fine')).toBe(1);
    });

    it('returns 0 when nothing failed', async () => {
      const { queue } = await flakyWorker();
      expect(await queue.retryFailed()).toBe(0);
    });

    it('moves each failed job once when asked twice at the same time', async () => {
      const { queue, state } = await flakyWorker();
      for (let i = 0; i < 20; i++) await queue.enqueue(`freeswitch:${i}`);
      await vi.waitFor(async () => expect((await queue.counts()).failed).toBe(20));
      state.healthy = true;
      const answers = await Promise.all([queue.retryFailed(), queue.retryFailed()]);
      expect(answers[0]! + answers[1]!).toBe(20);
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(20));
    });
  });

  describe(`${name}: requeue`, () => {
    /** A worker that counts runs per call and can hold a run open. */
    async function countingWorker() {
      const queue = await newQueue();
      const runs = new Map<string, number>();
      let gate: Promise<void> = Promise.resolve();
      queue.startWorker(
        async (callId) => {
          runs.set(callId, (runs.get(callId) ?? 0) + 1);
          await gate;
        },
        { concurrency: 2 },
      );
      return { queue, runs, hold: (until: Promise<void>) => (gate = until) };
    }

    it('runs a finished job again', async () => {
      const { queue, runs } = await countingWorker();
      await queue.enqueue('freeswitch:a');
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(1));
      expect(await queue.enqueue('freeswitch:a')).toBe(false);

      expect(await queue.requeue('freeswitch:a')).toBe(true);
      await vi.waitFor(() => expect(runs.get('freeswitch:a')).toBe(2));
      await vi.waitFor(async () => expect(await queue.counts()).toEqual({ pending: 0, processing: 0, done: 1, failed: 0 }));
    });

    it('queues a call that has no job yet', async () => {
      const { queue, runs } = await countingWorker();
      expect(await queue.requeue('freeswitch:new')).toBe(true);
      await vi.waitFor(() => expect(runs.get('freeswitch:new')).toBe(1));
    });

    it('does not queue a call whose job is running or waiting', async () => {
      const { queue, runs, hold } = await countingWorker();
      let release!: () => void;
      hold(new Promise<void>((resolve) => (release = resolve)));
      await queue.enqueue('freeswitch:a');
      await vi.waitFor(async () => expect((await queue.counts()).processing).toBe(1));
      expect(await queue.requeue('freeswitch:a')).toBe(false);
      release();
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(1));
      expect(runs.get('freeswitch:a')).toBe(1);
    });

    it('queues a call once when asked twice at the same time', async () => {
      const { queue, runs } = await countingWorker();
      await queue.enqueue('freeswitch:a');
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(1));
      const answers = await Promise.all([queue.requeue('freeswitch:a'), queue.requeue('freeswitch:a')]);
      expect(answers.filter(Boolean)).toHaveLength(1);
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(1));
      expect(runs.get('freeswitch:a')).toBe(2);
    });

    it('gives a failed job fresh attempts', async () => {
      const queue = await newQueue();
      let healthy = false;
      let tries = 0;
      queue.startWorker(
        async () => {
          tries += 1;
          if (!healthy) throw new Error('quota exceeded');
        },
        { concurrency: 1 },
      );
      await queue.enqueue('freeswitch:a');
      await vi.waitFor(async () => expect((await queue.counts()).failed).toBe(1));
      expect(tries).toBe(3);

      healthy = true;
      expect(await queue.requeue('freeswitch:a')).toBe(true);
      await vi.waitFor(async () => expect((await queue.counts()).done).toBe(1));
      expect(tries).toBe(4);
    });
  });
}
