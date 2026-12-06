import { describe, expect, it } from 'vitest';
import { aggregate, computeDetails, summaryGroups, windowFor } from '../../../server/analysis/aggregate.js';
import { handoffTypeOf } from '../../../shared/taxonomy.js';
import type { CallOutcome } from '../../../shared/types/call.types.js';
import type { FailureCategory } from '../../../shared/types/insight.types.js';
import { makeCall, makeInsight } from '../../helpers/factories.js';

const NOW = new Date('2026-12-08T12:00:00.000Z');

function call(id: string, outcome: CallOutcome, daysAgo: number, agentId = 'residential') {
  const startedAt = new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString();
  return makeCall({ nativeId: id, outcome, startedAt, agentId, humanTalkSec: outcome === 'handoff_answered' ? 120 : 0 });
}

function insight(id: string, category: FailureCategory, topic = 'fiber_prices' as const) {
  return makeInsight({
    callId: `freeswitch:${id}`,
    category,
    topic,
    handoffType: handoffTypeOf(category),
    suggestedFix: `fix ${category}`,
  });
}

const current = {
  calls: [
    call('r1', 'resolved', 1),
    call('r2', 'resolved', 2),
    call('a', 'handoff_answered', 1),
    call('b', 'handoff_answered', 2),
    call('c', 'handoff_abandoned', 3, 'business'),
    call('d', 'abandoned_ai', 3, 'business'),
  ],
  insights: [
    insight('a', 'missing_knowledge'),
    insight('b', 'missing_knowledge'),
    insight('c', 'policy_required', 'cancellation' as never),
    insight('d', 'missing_action', 'billing_refund' as never),
  ],
};
const previous = {
  calls: [call('p1', 'handoff_answered', 8), call('p2', 'resolved', 9)],
  insights: [insight('p1', 'missing_action')],
};

const run = (agent: string | null = null) =>
  aggregate({ range: '7d', agent, now: NOW, current, previous, agentModels: { residential: 'small', business: 'large' } });

describe('aggregate', () => {
  it('computes the KPIs', () => {
    const { kpis, failedCalls, analyzedCalls } = run();
    expect(kpis.totalCalls).toBe(6);
    expect(kpis.containmentRate).toBeCloseTo(2 / 6);
    expect(kpis.handoffsPer100).toBeCloseTo(50);
    expect(kpis.humanMinutes).toBe(4);
    expect(kpis.forcedShare).toBeCloseTo(3 / 4);
    expect([failedCalls, analyzedCalls]).toEqual([4, 4]);
  });

  it('ranks reasons and compares with the previous period', () => {
    const { reasons } = run();
    expect(reasons.map((r) => r.category)).toEqual(['missing_knowledge', 'missing_action', 'policy_required']);
    expect(reasons[0]).toMatchObject({ count: 2, share: 0.5, previousCount: 0, humanMinutes: 4, handoffType: 'forced' });
    expect(reasons[1]).toMatchObject({ count: 1, previousCount: 1, previousShare: 1 });
    expect(reasons[2]?.handoffType).toBe('planned');
  });

  it('shows each quote text once', () => {
    const { reasons } = run();
    // Both missing_knowledge insights quote the same line.
    expect(reasons[0]?.quotes).toHaveLength(1);
  });

  it('filters every number by agent but compares all agents', () => {
    const business = run('business');
    expect(business.kpis.totalCalls).toBe(2);
    expect(business.reasons.map((r) => r.category)).toEqual(['missing_action', 'policy_required']);
    expect(business.agents.map((a) => [a.agentId, a.agentModel, a.calls, a.topCategory])).toEqual([
      ['residential', 'small', 4, 'missing_knowledge'],
      ['business', 'large', 2, 'policy_required'],
    ]);
  });

  it('can filter on calls whose PBX record named no agent', () => {
    const untagged = { ...call('u', 'handoff_answered', 1), agentId: null };
    const data = { calls: [...current.calls, untagged], insights: [...current.insights, insight('u', 'loop_stuck')] };
    const result = aggregate({ range: '7d', agent: 'unknown', now: NOW, current: data, previous, agentModels: {} });
    expect(result.kpis.totalCalls).toBe(1);
    expect(result.reasons.map((r) => r.category)).toEqual(['loop_stuck']);
    expect(result.agents.find((a) => a.agentId === 'unknown')?.calls).toBe(1);
  });

  it('builds a daily trend for 7 days', () => {
    const { trend } = run();
    expect(trend.length).toBeGreaterThanOrEqual(7);
    const withCalls = trend.filter((p) => p.calls > 0);
    expect(withCalls.reduce((sum, p) => sum + p.calls, 0)).toBe(6);
  });

  it('builds summary groups from avoidable reasons only', () => {
    const groups = summaryGroups(current);
    expect(groups.map((g) => `${g.category}/${g.topic}`)).toEqual(['missing_knowledge/fiber_prices', 'missing_action/billing_refund']);
    expect(groups[0]).toMatchObject({ calls: 2, humanMinutes: 4, fixIdeas: ['fix missing_knowledge'] });
  });

  it('counts the specific gaps, ignoring case and spacing', () => {
    const group = [
      makeInsight({ callId: 'freeswitch:1', detail: 'Price of the 1 Gbps fiber plan', analyzedAt: '2026-12-01T10:00:00Z' }),
      makeInsight({ callId: 'freeswitch:2', detail: 'price of the  1 gbps fiber plan', analyzedAt: '2026-12-01T11:00:00Z' }),
      makeInsight({ callId: 'freeswitch:3', detail: 'Fiber coverage in Haifa' }),
      makeInsight({ callId: 'freeswitch:4', detail: '' }),
    ];
    expect(computeDetails(group)).toEqual([
      { detail: 'price of the  1 gbps fiber plan', count: 2, share: 0.5, exampleCallId: 'freeswitch:2' },
      { detail: 'Fiber coverage in Haifa', count: 1, share: 0.25, exampleCallId: 'freeswitch:3' },
    ]);
  });

  it('uses a same-length previous window', () => {
    const w = windowFor('24h', NOW);
    expect(w.to.getTime() - w.from.getTime()).toBe(w.from.getTime() - w.previousFrom.getTime());
  });
});
