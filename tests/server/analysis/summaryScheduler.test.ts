import { describe, expect, it } from 'vitest';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import { ProviderRegistry } from '../../../server/analysis/providers/registry.js';
import { SummaryScheduler, summaryKey } from '../../../server/analysis/summaryScheduler.js';
import { MemoryStore } from '../../../server/store/memoryStore.js';
import { makeCall, makeInsight, makeTranscript } from '../../helpers/factories.js';

const NOW = new Date('2026-12-01T12:00:00.000Z');

async function setup() {
  const store = new MemoryStore();
  await store.upsertCall(makeCall({ startedAt: '2026-12-01T10:00:00.000Z' }));
  await store.upsertTranscript(makeTranscript());
  await store.saveInsight(makeInsight());
  const registry = new ProviderRegistry([new MockProvider()], store, 'mock');
  return { store, scheduler: new SummaryScheduler({ store, registry, intervalMs: 120_000, now: () => NOW }) };
}

describe('SummaryScheduler', () => {
  it('writes a summary for every range, for all agents and each agent', async () => {
    const { store, scheduler } = await setup();
    expect(await scheduler.refreshAll()).toBe(true);
    for (const range of ['24h', '7d', '30d'] as const) {
      expect((await store.getSummary(summaryKey(range, null)))?.fixes).toHaveLength(1);
      expect(await store.getSummary(summaryKey(range, 'residential'))).not.toBeNull();
    }
  });

  it('skips the round when another copy holds the lock', async () => {
    const { store, scheduler } = await setup();
    const result = await store.withLock('summary-refresh', () => scheduler.refreshAll());
    expect(result).toBe(false);
  });

  it('reports the next run while started', () => {
    const scheduler = new SummaryScheduler({
      store: new MemoryStore(),
      registry: new ProviderRegistry([new MockProvider()], new MemoryStore(), 'mock'),
      intervalMs: 120_000,
    });
    scheduler.start();
    expect(scheduler.nextRunAt).toBeInstanceOf(Date);
    scheduler.stop();
    expect(scheduler.nextRunAt).toBeNull();
  });
});
