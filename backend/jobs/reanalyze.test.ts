import { describe, expect, it } from 'vitest';
import { MockProvider } from '../analysis/providers/mock.js';
import { ProviderRegistry } from '../analysis/providers/registry.js';
import type { InsightProvider } from '../analysis/providers/types.js';
import { MemoryStore } from '../store/memoryStore.js';
import { makeCall, makeInsight, makeTranscript } from '../testing/factories.js';
import { MemoryQueue } from './memoryQueue.js';
import { reanalyze } from './reanalyze.js';

const gemini: InsightProvider = { ...new MockProvider(), id: 'gemini', label: 'Gemini', model: 'gemini-test', isConfigured: () => true, analyzeCall: async () => ({}), summarize: async () => ({}) };

/** Calls started 1 hour ago, one insight each, written by the given models. */
async function setup(analyzedBy: Array<{ id: string; provider: string; model: string; hoursAgo?: number }>) {
  const store = new MemoryStore();
  const queue = new MemoryQueue();
  for (const { id, provider, model, hoursAgo = 1 } of analyzedBy) {
    const startedAt = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    await store.upsertCall(makeCall({ nativeId: id, startedAt, endedAt: startedAt }));
    await store.upsertTranscript(makeTranscript({ nativeId: id }));
    await store.saveInsight(makeInsight({ callId: `freeswitch:${id}`, provider, model }));
  }
  const registry = new ProviderRegistry([new MockProvider(), gemini], store, 'mock');
  return { store, queue, registry };
}

describe('reanalyze', () => {
  it('queues the calls of the range that another model analyzed', async () => {
    const { store, queue, registry } = await setup([
      { id: 'old-rules', provider: 'mock', model: 'rules-v1' },
      { id: 'other-name', provider: 'gemini', model: 'gemini-older' },
      { id: 'already', provider: 'gemini', model: 'gemini-test' },
      { id: 'too-old', provider: 'mock', model: 'rules-v1', hoursAgo: 48 },
    ]);
    await registry.setActive('gemini');

    expect(await reanalyze(store, queue, registry, '24h')).toBe(2);
    expect(await queue.get('freeswitch:old-rules')).toMatchObject({ status: 'pending' });
    expect(await queue.get('freeswitch:other-name')).toMatchObject({ status: 'pending' });
    expect(await queue.get('freeswitch:already')).toBeNull();
    expect(await queue.get('freeswitch:too-old')).toBeNull();

    // A wider range reaches the older call.
    expect(await reanalyze(store, queue, registry, '7d')).toBe(1);
    expect(await queue.get('freeswitch:too-old')).toMatchObject({ status: 'pending' });
  });

  it('does nothing when the active model analyzed every call', async () => {
    const { store, queue, registry } = await setup([{ id: 'a', provider: 'mock', model: 'rules-v1' }]);
    expect(await reanalyze(store, queue, registry, '7d')).toBe(0);
  });

  it('does not queue a call that is already waiting', async () => {
    const { store, queue, registry } = await setup([{ id: 'a', provider: 'mock', model: 'rules-v1' }]);
    await registry.setActive('gemini');
    expect(await reanalyze(store, queue, registry, '7d')).toBe(1);
    expect(await reanalyze(store, queue, registry, '7d')).toBe(0);
  });

  it('queues more calls than one batch', async () => {
    const { store, queue, registry } = await setup(Array.from({ length: 120 }, (_, i) => ({ id: `c${i}`, provider: 'mock', model: 'rules-v1' })));
    await registry.setActive('gemini');
    expect(await reanalyze(store, queue, registry, '24h')).toBe(120);
    expect((await queue.counts()).pending).toBe(120);
  });
});
