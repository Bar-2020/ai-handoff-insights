import { describe, expect, it } from 'vitest';
import { createRng } from '../shared/scenarios/random.js';
import { SCENARIO_TEMPLATES } from '../shared/scenarios/templates.js';
import { backfillStartTimes, createSimCall, weightsAt } from './callModel.js';

const NOW = 1_764_936_000;

describe('createSimCall', () => {
  it('keeps timestamps in order', () => {
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) {
      const call = createSimCall({ rng, startedAt: NOW });
      expect(call.answeredAt).toBeGreaterThanOrEqual(call.startedAt);
      expect(call.aiEndedAt).toBeGreaterThan(call.answeredAt);
      expect(call.endedAt).toBeGreaterThanOrEqual(call.aiEndedAt);
      if (call.agentAnsweredAt !== null) expect(call.agentAnsweredAt).toBeGreaterThan(call.queueJoinedAt!);
    }
  });

  it('matches the outcome to the scenario', () => {
    const rng = createRng(4);
    for (let i = 0; i < 300; i++) {
      const call = createSimCall({ rng, startedAt: NOW });
      const { ending } = call.scenario;
      if (ending === 'resolved') expect(call.outcome).toBe('resolved');
      if (ending === 'hangup') expect(call.outcome).toBe('abandoned_ai');
      if (ending === 'handoff') expect(call.outcome).toMatch(/^handoff_/);
      expect(call.queueJoinedAt !== null).toBe(ending === 'handoff');
    }
  });

  it('uses FreeSWITCH-style uuids', () => {
    expect(createSimCall({ rng: createRng(5), startedAt: NOW }).nativeId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('backfillStartTimes', () => {
  it('spreads calls over the requested days, oldest first', () => {
    const times = backfillStartTimes(createRng(6), NOW, 7, 100);
    expect(times.length).toBeGreaterThan(600);
    expect(times[0]).toBeGreaterThanOrEqual(NOW - 7 * 86_400);
    expect(times.at(-1)).toBeLessThan(NOW);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('stays inside the last N days at any time of day', () => {
    // Late in the day, whole calendar days would reach almost one extra day back.
    const lateEvening = NOW + 9.5 * 3600;
    const times = backfillStartTimes(createRng(6), lateEvening, 7, 100);
    expect(times[0]).toBeGreaterThanOrEqual(lateEvening - 7 * 86_400);
  });
});

describe('AI agent profiles', () => {
  it('gives each agent its own weak spots', () => {
    const rng = createRng(8);
    const misunderstood: Record<string, number> = { residential: 0, business: 0 };
    const total: Record<string, number> = { residential: 0, business: 0 };
    for (let i = 0; i < 6000; i++) {
      const call = createSimCall({ rng, startedAt: NOW });
      total[call.aiAgent.id]! += 1;
      if (call.scenario.label?.category === 'misunderstanding') misunderstood[call.aiAgent.id]! += 1;
    }
    expect(total.residential! / 6000).toBeCloseTo(0.7, 1);
    expect(misunderstood.residential! / total.residential!).toBeGreaterThan(3 * (misunderstood.business! / total.business!));
  });
});

describe('weightsAt', () => {
  const weigh = (ageSec: number, id: string) => weightsAt(NOW - ageSec, NOW)(SCENARIO_TEMPLATES.find((t) => t.id === id)!);
  const base = (id: string) => SCENARIO_TEMPLATES.find((t) => t.id === id)!.weight;

  it('raises the price gaps in the last 3 days only', () => {
    for (const id of ['fiber_bundle_price_missing_knowledge', 'fiber_discount_stack_missing_knowledge']) {
      expect(weigh(86_400, id)).toBeCloseTo(base(id) * 1.8);
      expect(weigh(5 * 86_400, id)).toBe(base(id));
    }
  });

  it('leaves everything else alone, including the plan price the AI knows', () => {
    for (const id of ['fiber_price_resolved', 'refund_missing_action', 'bill_proration_missing_knowledge']) {
      expect(weigh(86_400, id)).toBe(base(id));
    }
  });
});
