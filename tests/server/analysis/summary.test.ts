import { describe, expect, it } from 'vitest';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import type { InsightProvider } from '../../../server/analysis/providers/types.js';
import { buildSummary, findUngroundedNumbers, signatureOf, withDetails } from '../../../server/analysis/summary.js';
import { makeCall, makeInsight } from '../../helpers/factories.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');
const data = {
  calls: [makeCall({ nativeId: 'a', humanTalkSec: 300 }), makeCall({ nativeId: 'b', humanTalkSec: 300 })],
  insights: [
    makeInsight({ callId: 'freeswitch:a', evidenceQuote: 'אין לי את המחירים', suggestedFix: 'Add the 2026 price list.' }),
    makeInsight({ callId: 'freeswitch:b', evidenceQuote: 'אין לי את המחירים', suggestedFix: 'Add the 2026 price list.' }),
  ],
};

function providerSaying(draft: unknown): InsightProvider & { calls: number } {
  const provider = {
    ...new MockProvider(),
    id: 'gemini' as const,
    label: 'stub',
    model: 'stub-1',
    calls: 0,
    isConfigured: () => true,
    analyzeCall: async () => ({}),
    summarize: async () => {
      provider.calls += 1;
      return draft;
    },
  };
  return provider;
}

const goodDraft = {
  headline: 'Missing fiber prices send the most callers to a human.',
  fixes: [{ category: 'missing_knowledge', topic: 'fiber_prices', title: 'Add the 2026 price list', action: 'Load current prices.' }],
};

describe('buildSummary', () => {
  it('uses the provider text and attaches numbers from code', async () => {
    const summary = await buildSummary({ range: '7d', agent: null, data, provider: providerSaying(goodDraft), previous: null, now: NOW });
    expect(summary).toMatchObject({ source: 'llm', provider: 'gemini', headline: goodDraft.headline });
    expect(summary.fixes[0]).toMatchObject({ calls: 2, humanMinutes: 10, exampleQuote: 'אין לי את המחירים', exampleCallId: 'freeswitch:a' });
  });

  it('falls back to the template when the text has made-up numbers', async () => {
    const lying = { ...goodDraft, headline: 'Fixing this saves 340 hours a month.' };
    const summary = await buildSummary({ range: '7d', agent: null, data, provider: providerSaying(lying), previous: null, now: NOW });
    expect(summary.source).toBe('template');
    expect(summary.fixes[0]?.calls).toBe(2);
  });

  it('falls back when the provider invents a group', async () => {
    const draft = { ...goodDraft, fixes: [{ ...goodDraft.fixes[0], topic: 'router_setup' }] };
    const summary = await buildSummary({ range: '7d', agent: null, data, provider: providerSaying(draft), previous: null, now: NOW });
    expect(summary.source).toBe('template');
  });

  it('reuses the text when the top groups did not change', async () => {
    const provider = providerSaying(goodDraft);
    const first = await buildSummary({ range: '7d', agent: null, data, provider, previous: null, now: NOW });
    const more = { calls: [...data.calls, makeCall({ nativeId: 'c' })], insights: [...data.insights, makeInsight({ callId: 'freeswitch:c', evidenceQuote: 'x', suggestedFix: 'Add the 2026 price list.' })] };
    const second = await buildSummary({ range: '7d', agent: null, data: more, provider, previous: first, now: NOW });
    expect(provider.calls).toBe(1);
    expect(second.fixes[0]?.calls).toBe(3);
  });

  it('names the most common gaps in the template text', async () => {
    const summary = await buildSummary({ range: '7d', agent: null, data, provider: providerSaying({ bad: true }), previous: null, now: NOW });
    expect(summary.source).toBe('template');
    expect(summary.fixes[0]?.action).toContain('Most common: Price of the 1 Gbps fiber plan.');
  });

  it('says so when there is nothing to fix', async () => {
    const summary = await buildSummary({ range: '24h', agent: null, data: { calls: [], insights: [] }, provider: new MockProvider(), previous: null, now: NOW });
    expect(summary).toMatchObject({ source: 'template', fixes: [], headline: 'No avoidable handoffs in this period.' });
  });
});

describe('withDetails', () => {
  it('ends the fix as a sentence and keeps it within the action limit', () => {
    expect(withDetails('Add 2026 prices to the KB', ['Price of the 1 Gbps plan'])).toBe('Add 2026 prices to the KB. Most common: Price of the 1 Gbps plan.');
    expect(withDetails('Add prices.', [])).toBe('Add prices.');
    const long = withDetails('x'.repeat(300), ['y'.repeat(120), 'z'.repeat(120)]);
    expect(long.length).toBeLessThanOrEqual(500);
    expect(long).toContain('y'.repeat(120));
    expect(long).not.toContain('z');
  });
});

describe('signatureOf', () => {
  it('ignores the order and casing of gaps', () => {
    const group = { category: 'missing_knowledge' as const, topic: 'fiber_prices' as const, calls: 3, humanMinutes: 9, quotes: [], fixIdeas: ['Add prices.'] };
    const a = signatureOf([{ ...group, details: ['Price of the 1 Gbps plan', 'Price of the 500 Mbps plan'] }]);
    const b = signatureOf([{ ...group, details: ['price of the 500 Mbps plan', 'Price of the 1 Gbps plan'] }]);
    expect(a).toBe(b);
    expect(signatureOf([{ ...group, details: ['Fiber coverage in Haifa'] }])).not.toBe(a);
  });
});

describe('findUngroundedNumbers', () => {
  it('flags numbers that are not in the input', () => {
    expect(findUngroundedNumbers('Saves 12 hours, 2026 prices', { calls: 12, quote: '2026' })).toEqual([]);
    expect(findUngroundedNumbers('Saves 40% of time', { calls: 12 })).toEqual(['40']);
  });
});
