import { describe, expect, it } from 'vitest';
import { createRng } from '../../shared/scenarios/random.js';
import { backfillStartTimes, createSimCall } from '../../simulator/callModel.js';

const NOW = 1_764_936_000;

describe('createSimCall', () => {
  it('keeps timestamps in order', () => {
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) {
      const call = createSimCall({ pbx: 'freeswitch', rng, startedAt: NOW });
      expect(call.answeredAt).toBeGreaterThanOrEqual(call.startedAt);
      expect(call.aiEndedAt).toBeGreaterThan(call.answeredAt);
      expect(call.endedAt).toBeGreaterThanOrEqual(call.aiEndedAt);
      if (call.agentAnsweredAt !== null) expect(call.agentAnsweredAt).toBeGreaterThan(call.queueJoinedAt!);
    }
  });

  it('matches the outcome to the scenario', () => {
    const rng = createRng(4);
    for (let i = 0; i < 300; i++) {
      const call = createSimCall({ pbx: 'asterisk', rng, startedAt: NOW });
      const { ending } = call.scenario;
      if (ending === 'resolved') expect(call.outcome).toBe('resolved');
      if (ending === 'hangup') expect(call.outcome).toBe('abandoned_ai');
      if (ending === 'handoff') expect(call.outcome).toMatch(/^handoff_/);
      expect(call.queueJoinedAt !== null).toBe(ending === 'handoff');
    }
  });

  it('uses PBX-style ids', () => {
    const rng = createRng(5);
    expect(createSimCall({ pbx: 'freeswitch', rng, startedAt: NOW }).nativeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(createSimCall({ pbx: 'asterisk', rng, startedAt: NOW }).nativeId).toMatch(/^1764936000\.\d+$/);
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
      const call = createSimCall({ pbx: 'freeswitch', rng, startedAt: NOW });
      total[call.aiAgent.id]! += 1;
      if (call.scenario.label?.category === 'misunderstanding') misunderstood[call.aiAgent.id]! += 1;
    }
    expect(total.residential! / 6000).toBeCloseTo(0.7, 1);
    expect(misunderstood.residential! / total.residential!).toBeGreaterThan(3 * (misunderstood.business! / total.business!));
  });
});
