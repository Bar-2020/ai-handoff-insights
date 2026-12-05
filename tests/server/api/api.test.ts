import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { CallDetail, CallsResponse, InsightsResponse, JobsResponse, ProviderSettings, StatsResponse } from '../../../shared/types/api.types.js';
import { createRng } from '../../../shared/scenarios/random.js';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import type { InsightProvider } from '../../../server/analysis/providers/types.js';
import { AsteriskCallTracker } from '../../../server/ingest/asteriskEvents.js';
import { buildTranscriptPayload } from '../../../simulator/aiBot.js';
import { buildAmiEvents } from '../../../simulator/asterisk/amiEvents.js';
import { backfillStartTimes, createSimCall, weightsAt } from '../../../simulator/callModel.js';
import { buildFreeswitchCdr, encodeCdr } from '../../../simulator/freeswitch/cdrBuilder.js';
import { TEST_TOKEN, createTestApp } from '../../helpers/app.js';

const auth = { Authorization: `Bearer ${TEST_TOKEN}` };

/** Feeds a week of simulated calls from both PBXs through the real ingest paths. */
async function seedWeek(ctx: ReturnType<typeof createTestApp>) {
  const rng = createRng(99);
  const now = Math.floor(Date.now() / 1000);
  const tracker = new AsteriskCallTracker();
  const times = backfillStartTimes(rng, now, 7, 60);
  for (const [i, startedAt] of times.entries()) {
    const pbx = i % 2 ? 'asterisk' : 'freeswitch';
    const call = createSimCall({ pbx, rng, startedAt, weightOf: weightsAt(startedAt, now) });
    await request(ctx.app).post('/ingest/transcripts').set(auth).send(buildTranscriptPayload(call)).expect(200);
    if (pbx === 'freeswitch') {
      const { body, contentType } = encodeCdr(buildFreeswitchCdr(call), 'form');
      await request(ctx.app).post('/ingest/freeswitch/cdr').set(auth).set('Content-Type', contentType).send(body).expect(200);
    } else {
      for (const event of buildAmiEvents(call)) {
        const record = tracker.handle(event);
        if (record) await ctx.ingest.call(record);
      }
    }
  }
  return times.length;
}

describe('API end to end', () => {
  it('turns a week of calls from both PBXs into ranked reasons', async () => {
    const ctx = createTestApp({ worker: true });
    const total = await seedWeek(ctx);
    await vi.waitFor(async () => expect((await ctx.queue.counts()).pending + (await ctx.queue.counts()).processing).toBe(0), { timeout: 10_000 });
    await request(ctx.app).post('/api/summary/refresh').expect(200);

    const res = await request(ctx.app).get('/api/insights?range=7d').expect(200);
    const body = res.body as InsightsResponse;
    expect(body.kpis.totalCalls).toBeGreaterThan(total * 0.9);
    expect(body.analyzedCalls).toBe(body.failedCalls);
    expect(body.kpis.containmentRate).toBeGreaterThan(0.15);
    expect(body.kpis.containmentRate).toBeLessThan(0.4);
    // The scenario weights make these the top three.
    expect(body.reasons.slice(0, 3).map((r) => r.category)).toEqual(['missing_knowledge', 'missing_action', 'misunderstanding']);
    expect(body.agents.map((a) => a.agentId).sort()).toEqual(['business', 'residential']);
    expect(body.summary?.fixes[0]).toMatchObject({ category: 'missing_knowledge', topic: 'fiber_prices' });

    const residential = (await request(ctx.app).get('/api/insights?range=7d&agent=residential')).body as InsightsResponse;
    const business = (await request(ctx.app).get('/api/insights?range=7d&agent=business')).body as InsightsResponse;
    const share = (b: InsightsResponse, c: string) => b.reasons.find((r) => r.category === c)?.share ?? 0;
    expect(share(residential, 'misunderstanding')).toBeGreaterThan(share(business, 'misunderstanding'));

    const stats = (await request(ctx.app).get('/api/stats')).body as StatsResponse;
    // Queue counts cover all time; the backfill starts a little over 7 days ago.
    expect(stats.jobs.done).toBeGreaterThanOrEqual(body.analyzedCalls);
    expect(stats.jobs.failed).toBe(0);
  });

  it('lists calls for a reason and shows one call with its redacted transcript', async () => {
    const ctx = createTestApp({ worker: true });
    await seedWeek(ctx);
    await vi.waitFor(async () => expect((await ctx.queue.counts()).pending).toBe(0), { timeout: 10_000 });

    const list = (await request(ctx.app).get('/api/calls?range=7d&category=missing_action&limit=5')).body as CallsResponse;
    expect(list.calls).toHaveLength(5);
    expect(list.calls.every((c) => c.category === 'missing_action')).toBe(true);

    const refund = list.calls.find((c) => c.topic === 'billing_refund')!;
    const detail = (await request(ctx.app).get(`/api/calls/${encodeURIComponent(refund.callId)}`)).body as CallDetail;
    expect(detail.insight?.category).toBe('missing_action');
    expect(detail.job?.status).toBe('done');
    expect(JSON.stringify(detail.transcript)).toMatch(/\*{7}\d{3}/); // phone number masked
    expect(JSON.stringify(detail.transcript)).not.toMatch(/05\d{8}/);

    await request(ctx.app).get('/api/calls/freeswitch%3Anope').expect(404);
  });

  it('shows failed jobs and retries them', async () => {
    let healthy = false;
    const flaky: InsightProvider = Object.assign(Object.create(new MockProvider()) as InsightProvider, {
      analyzeCall: async (input: never) => {
        if (!healthy) throw new Error('quota exceeded');
        return new MockProvider().analyzeCall(input);
      },
    });
    const ctx = createTestApp({ worker: true, providers: [flaky] });
    await seedWeek(ctx);
    await vi.waitFor(async () => expect((await ctx.queue.counts()).failed).toBeGreaterThan(0), { timeout: 10_000 });
    await vi.waitFor(async () => expect((await ctx.queue.counts()).pending).toBe(0), { timeout: 10_000 });

    const jobs = (await request(ctx.app).get('/api/jobs')).body as JobsResponse;
    expect(jobs.failed[0]).toMatchObject({ status: 'failed', attempts: 3, error: 'quota exceeded' });

    healthy = true;
    const callId = jobs.failed[0]!.callId;
    await request(ctx.app).post(`/api/jobs/${encodeURIComponent(callId)}/retry`).expect(200);
    await vi.waitFor(async () => expect((await ctx.store.getInsight(callId))).not.toBeNull());
    await request(ctx.app).post(`/api/jobs/${encodeURIComponent(callId)}/retry`).expect(409);
  });

  it('switches the provider and refuses unconfigured ones', async () => {
    const gemini: InsightProvider = { ...new MockProvider(), id: 'gemini', label: 'Gemini', model: 'g', isConfigured: () => false, analyzeCall: async () => ({}), summarize: async () => ({}) };
    const openai: InsightProvider = { ...gemini, id: 'openai', label: 'OpenAI', isConfigured: () => true };
    const ctx = createTestApp({ providers: [new MockProvider(), gemini, openai] });

    const before = (await request(ctx.app).get('/api/settings/provider')).body as ProviderSettings;
    expect(before.active).toBe('mock');
    expect(before.options.find((o) => o.id === 'gemini')?.configured).toBe(false);

    await request(ctx.app).put('/api/settings/provider').send({ id: 'gemini' }).expect(400);
    const after = (await request(ctx.app).put('/api/settings/provider').send({ id: 'openai' }).expect(200)).body as ProviderSettings;
    expect(after.active).toBe('openai');
  });

  it('rejects bad query parameters', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/insights?range=1y').expect(400);
  });
});
