import { describe, expect, it, vi } from 'vitest';
import { MockProvider } from '../../server/analysis/providers/mock.js';
import { ProviderRegistry } from '../../server/analysis/providers/registry.js';
import type { InsightProvider } from '../../server/analysis/providers/types.js';
import { Ingest } from '../../server/jobs/enqueue.js';
import { MemoryQueue } from '../../server/jobs/memoryQueue.js';
import { PermanentJobError } from '../../server/jobs/types.js';
import { MemoryStore } from '../../server/store/memoryStore.js';
import { startAnalysisWorker } from '../../worker/jobRunner.js';
import { makeCall, makeTranscript } from '../helpers/factories.js';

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

function setup(provider: InsightProvider) {
  const store = new MemoryStore();
  const queue = new MemoryQueue(FAST_RETRY);
  const registry = new ProviderRegistry([provider], store, 'mock');
  return { store, queue, registry, ingest: new Ingest(store, queue) };
}

describe('analysis workers', () => {
  it('3 workers on 50 jobs: every call analyzed exactly once', async () => {
    const { provider, seen } = countingProvider();
    const deps = setup(provider);
    for (let i = 0; i < 3; i++) startAnalysisWorker({ ...deps, concurrency: 4 });
    await seed(deps.ingest, 50);

    await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(50));
    expect(seen.size).toBe(50);
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
    expect((await deps.store.insightsBetween(new Date(0), new Date('2100-01-01'))).length).toBe(50);
  });

  it('picks up jobs queued while it is idle, without polling', async () => {
    const { provider } = countingProvider();
    const deps = setup(provider);
    startAnalysisWorker({ ...deps, concurrency: 1 });
    await seed(deps.ingest, 1);
    await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(1));
  });

  it('retries a failing provider, then succeeds', async () => {
    const { provider, seen } = countingProvider(2);
    const deps = setup(provider);
    startAnalysisWorker({ ...deps, concurrency: 1 });
    await seed(deps.ingest, 1);
    await vi.waitFor(async () => expect((await deps.queue.counts()).done).toBe(1));
    expect(seen.get('freeswitch:call-0')).toBe(3);
  });

  it('marks the job failed after 3 attempts, keeps the error, and allows a manual retry', async () => {
    const { provider, seen } = countingProvider(3);
    const deps = setup(provider);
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
    const queue = new MemoryQueue(FAST_RETRY);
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
