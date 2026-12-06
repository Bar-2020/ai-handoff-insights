import { describe, expect, it } from 'vitest';
import { analyzeStoredCall } from '../../../server/analysis/analyzeCall.js';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import { ProviderRegistry } from '../../../server/analysis/providers/registry.js';
import type { InsightProvider } from '../../../server/analysis/providers/types.js';
import { MemoryStore } from '../../../server/store/memoryStore.js';
import { makeCall, makeTranscript } from '../../helpers/factories.js';

async function setup(provider: InsightProvider = new MockProvider()) {
  const store = new MemoryStore();
  const registry = new ProviderRegistry([provider], store, provider.id);
  await store.upsertCall(makeCall());
  await store.upsertTranscript(
    makeTranscript({
      turns: [
        { index: 0, speaker: 'bot', text: 'Hi, how can I help?', atSec: 0 },
        { index: 1, speaker: 'caller', text: 'How much is the fiber plan? Call me on 0521234567', atSec: 4 },
        { index: 2, speaker: 'bot', text: "I'm sorry, I don't have the current prices for that plan.", atSec: 9 },
      ],
    }),
  );
  return { store, registry };
}

describe('analyzeStoredCall', () => {
  it('analyzes, validates and saves the insight once', async () => {
    const deps = await setup();
    const first = await analyzeStoredCall('freeswitch:a1b2c3', deps);
    expect(first.status).toBe('saved');
    expect(await deps.store.getInsight('freeswitch:a1b2c3')).toMatchObject({ category: 'missing_knowledge', topic: 'fiber_prices' });
    expect(await analyzeStoredCall('freeswitch:a1b2c3', deps)).toEqual({ status: 'skipped', reason: 'already analyzed' });
  });

  it('sends only redacted text to the provider', async () => {
    const seen: string[] = [];
    const spy: InsightProvider = Object.assign(Object.create(new MockProvider()), {
      analyzeCall: async (input: { turns: Array<{ text: string }> }) => {
        seen.push(...input.turns.map((t) => t.text));
        return new MockProvider().analyzeCall(input as never);
      },
    });
    await analyzeStoredCall('freeswitch:a1b2c3', await setup(spy));
    expect(seen.join(' ')).not.toContain('0521234567');
    expect(seen.join(' ')).toContain('*******567');
  });

  it('fails when the provider makes up a quote', async () => {
    const liar: InsightProvider = {
      ...new MockProvider(),
      id: 'mock',
      label: 'liar',
      model: 'x',
      isConfigured: () => true,
      summarize: async () => ({}),
      analyzeCall: async () => ({
        category: 'missing_action',
        topic: 'billing_refund',
        failureTurn: 1,
        evidenceQuote: 'I cannot issue refunds',
        detail: 'x',
        rootCause: 'x',
        suggestedFix: 'y',
        confidence: 0.9,
      }),
    };
    const deps = await setup(liar);
    await expect(analyzeStoredCall('freeswitch:a1b2c3', deps)).rejects.toThrow(/does not appear/);
    expect(await deps.store.getInsight('freeswitch:a1b2c3')).toBeNull();
  });

  it('skips calls the AI finished', async () => {
    const deps = await setup();
    await deps.store.upsertCall(makeCall({ outcome: 'resolved' }));
    expect((await analyzeStoredCall('freeswitch:a1b2c3', deps)).status).toBe('skipped');
  });
});
