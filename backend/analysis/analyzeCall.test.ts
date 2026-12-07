import { describe, expect, it } from 'vitest';
import { MemoryStore } from '../store/memoryStore.js';
import { makeCall, makeTranscript } from '../testing/factories.js';
import { analyzeStoredCall } from './analyzeCall.js';
import { MockProvider } from './providers/mock.js';
import { ProviderRegistry } from './providers/registry.js';
import type { InsightProvider } from './providers/types.js';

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

  describe('when another model analyzed the call earlier', () => {
    /** A second provider that answers like the offline rules, under another name. */
    function secondModel(analyzeCall?: InsightProvider['analyzeCall']): InsightProvider {
      const mock = new MockProvider();
      return {
        id: 'gemini',
        label: 'Gemini',
        model: 'gemini-test',
        isConfigured: () => true,
        summarize: (input) => mock.summarize(input),
        analyzeCall: analyzeCall ?? ((input) => mock.analyzeCall(input)),
      };
    }

    async function analyzedByMock(second: InsightProvider) {
      const { store } = await setup();
      const registry = new ProviderRegistry([new MockProvider(), second], store, 'mock');
      const deps = { store, registry };
      await analyzeStoredCall('freeswitch:a1b2c3', deps);
      return deps;
    }

    it('analyzes it again and replaces the result', async () => {
      const deps = await analyzedByMock(secondModel());
      expect((await deps.store.getInsight('freeswitch:a1b2c3'))?.provider).toBe('mock');

      await deps.registry.setActive('gemini');
      expect((await analyzeStoredCall('freeswitch:a1b2c3', deps)).status).toBe('saved');
      expect(await deps.store.getInsight('freeswitch:a1b2c3')).toMatchObject({ provider: 'gemini', model: 'gemini-test' });
      expect(await analyzeStoredCall('freeswitch:a1b2c3', deps)).toEqual({ status: 'skipped', reason: 'already analyzed' });
    });

    it('analyzes it again when only the model name changed', async () => {
      const deps = await analyzedByMock(secondModel());
      await deps.registry.setActive('gemini');
      await analyzeStoredCall('freeswitch:a1b2c3', deps);

      const newer = { ...secondModel(), model: 'gemini-newer' };
      const registry = new ProviderRegistry([new MockProvider(), newer], deps.store, 'gemini');
      expect((await analyzeStoredCall('freeswitch:a1b2c3', { store: deps.store, registry })).status).toBe('saved');
      expect((await deps.store.getInsight('freeswitch:a1b2c3'))?.model).toBe('gemini-newer');
    });

    it('keeps the earlier result when the new model fails', async () => {
      const deps = await analyzedByMock(
        secondModel(async () => {
          throw new Error('quota exceeded');
        }),
      );
      await deps.registry.setActive('gemini');
      await expect(analyzeStoredCall('freeswitch:a1b2c3', deps)).rejects.toThrow('quota exceeded');
      expect(await deps.store.getInsight('freeswitch:a1b2c3')).toMatchObject({ provider: 'mock', model: 'rules-v1' });
    });

    it('keeps the earlier result when the new model makes up a quote', async () => {
      const deps = await analyzedByMock(
        secondModel(async () => ({
          category: 'missing_action',
          topic: 'billing_refund',
          failureTurn: 1,
          evidenceQuote: 'I cannot issue refunds',
          detail: 'x',
          rootCause: 'x',
          suggestedFix: 'y',
          confidence: 0.9,
        })),
      );
      await deps.registry.setActive('gemini');
      await expect(analyzeStoredCall('freeswitch:a1b2c3', deps)).rejects.toThrow(/does not appear/);
      expect((await deps.store.getInsight('freeswitch:a1b2c3'))?.provider).toBe('mock');
    });
  });
});
