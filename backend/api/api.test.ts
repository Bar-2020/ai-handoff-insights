import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../../shared/scenarios/random.js';
import type { AnalysisResponse, CallDetail, CallsResponse, InsightsResponse, JobsResponse, ProviderSettings, ReanalyzeResponse, RetryFailedResponse, StatsResponse } from '../../shared/types/api.types.js';
import { buildTranscriptPayload } from '../../simulator/aiBot.js';
import { backfillStartTimes, createSimCall, weightsAt } from '../../simulator/callModel.js';
import { buildFreeswitchCdr, encodeCdr } from '../../simulator/freeswitch/cdrBuilder.js';
import { MockProvider } from '../analysis/providers/mock.js';
import { startAnalysisWorker } from '../jobs/jobRunner.js';
import type { InsightProvider } from '../analysis/providers/types.js';
import { TEST_TOKEN, createTestApp } from '../testing/app.js';

const auth = { Authorization: `Bearer ${TEST_TOKEN}` };

/** Feeds a week of simulated calls through the real ingest endpoints. */
async function seedWeek(ctx: ReturnType<typeof createTestApp>) {
  const rng = createRng(99);
  const now = Math.floor(Date.now() / 1000);
  const times = backfillStartTimes(rng, now, 7, 60);
  for (const [i, startedAt] of times.entries()) {
    const call = createSimCall({ rng, startedAt, weightOf: weightsAt(startedAt, now) });
    await request(ctx.app).post('/ingest/transcripts').set(auth).send(buildTranscriptPayload(call)).expect(200);
    // mod_json_cdr can send either body, so cover both.
    const { body, contentType } = encodeCdr(buildFreeswitchCdr(call), i % 2 ? 'json' : 'form');
    await request(ctx.app).post('/ingest/freeswitch/cdr').set(auth).set('Content-Type', contentType).send(body).expect(200);
  }
  return times.length;
}

/** A second model that answers like the offline rules, so tests can tell the two apart by name. */
function stubGemini(): InsightProvider {
  const rules = new MockProvider();
  return { id: 'gemini', label: 'Gemini', model: 'gemini-test', isConfigured: () => true, analyzeCall: (input) => rules.analyzeCall(input), summarize: (input) => rules.summarize(input) };
}

const idle = (ctx: ReturnType<typeof createTestApp>) => async () => {
  const counts = await ctx.queue.counts();
  expect(counts.pending + counts.processing).toBe(0);
};

describe('API end to end', () => {
  it('turns a week of calls into ranked reasons', async () => {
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

  it('lists the jobs waiting for a worker, next in line first, with their total in the counts', async () => {
    const ctx = createTestApp(); // no worker: every unfinished call stays in line
    await seedWeek(ctx);

    const jobs = (await request(ctx.app).get('/api/jobs').expect(200)).body as JobsResponse;
    expect(jobs.counts.pending).toBeGreaterThan(50);
    expect(jobs.waiting).toHaveLength(50);
    expect(jobs.waiting.every((job) => job.status === 'pending' && job.attempts === 0)).toBe(true);
    const queued = jobs.waiting.map((job) => Date.parse(job.updatedAt));
    expect([...queued].sort((a, b) => a - b)).toEqual(queued);
    expect(new Set(jobs.waiting.map((job) => job.callId)).size).toBe(50);

    // A worker starts, and the list empties as the jobs run.
    startAnalysisWorker({ queue: ctx.queue, store: ctx.store, registry: ctx.registry, concurrency: 4 });
    await vi.waitFor(async () => expect(((await request(ctx.app).get('/api/jobs')).body as JobsResponse).waiting).toEqual([]), { timeout: 10_000 });
  });

  it('re-analyzes every failed job at once', async () => {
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
    const { failed } = await ctx.queue.counts();

    healthy = true;
    const answer = (await request(ctx.app).post('/api/jobs/retry-failed').expect(200)).body as RetryFailedResponse;
    expect(answer.retried).toBe(failed);
    await vi.waitFor(async () => expect(await ctx.queue.counts()).toMatchObject({ failed: 0, pending: 0, processing: 0 }), { timeout: 10_000 });

    expect(((await request(ctx.app).post('/api/jobs/retry-failed').expect(200)).body as RetryFailedResponse).retried).toBe(0);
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

  it('shows which model analyzed each call and filters the list by it', async () => {
    const ctx = createTestApp({ worker: true, providers: [new MockProvider(), stubGemini()] });
    await seedWeek(ctx);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });
    await request(ctx.app).put('/api/settings/provider').send({ id: 'gemini' }).expect(200);

    // One more call the AI does not finish arrives after the switch, as a call that ended a minute ago would.
    const rng = createRng(7);
    const startedAt = Math.floor(Date.now() / 1000) - 60;
    let fresh = createSimCall({ rng, startedAt });
    while (fresh.outcome === 'resolved') fresh = createSimCall({ rng, startedAt });
    await request(ctx.app).post('/ingest/transcripts').set(auth).send(buildTranscriptPayload(fresh)).expect(200);
    const { body, contentType } = encodeCdr(buildFreeswitchCdr(fresh), 'json');
    await request(ctx.app).post('/ingest/freeswitch/cdr').set(auth).set('Content-Type', contentType).send(body).expect(200);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });

    const all = (await request(ctx.app).get('/api/calls?range=24h&limit=200')).body as CallsResponse;
    const bySwitch = (provider: string) => all.calls.filter((c) => c.provider === provider);
    expect(all.calls.every((c) => c.provider === null || c.analyzedAt !== null)).toBe(true);
    expect(bySwitch('mock').length).toBeGreaterThan(0);
    // Newest first: the call after the switch is at the top and was analyzed by the new model.
    expect(all.calls[0]).toMatchObject({ callId: `freeswitch:${fresh.nativeId}`, provider: 'gemini', model: 'gemini-test' });

    const onlyMock = (await request(ctx.app).get('/api/calls?range=24h&limit=200&provider=mock')).body as CallsResponse;
    expect(onlyMock.calls.length).toBeGreaterThan(0);
    expect(onlyMock.calls.every((c) => c.provider === 'mock' && c.model === 'rules-v1')).toBe(true);
    // The counts for the filter menu ignore the provider filter, so both stay on offer.
    expect(onlyMock.providers).toEqual(all.providers);
    expect(all.providers.find((p) => p.provider === 'mock')?.calls).toBe(bySwitch('mock').length);

    const detail = (await request(ctx.app).get(`/api/calls/${encodeURIComponent(onlyMock.calls[0]!.callId)}`)).body as CallDetail;
    expect(detail.insight).toMatchObject({ provider: 'mock', model: 'rules-v1' });
  });

  it('analyzes the calls of a period again after switching models', async () => {
    const ctx = createTestApp({ worker: true, providers: [new MockProvider(), stubGemini()] });
    await seedWeek(ctx);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });

    const before = (await request(ctx.app).get('/api/analysis?range=7d')).body as AnalysisResponse;
    expect(before.active).toEqual({ provider: 'mock', model: 'rules-v1' });
    expect(before).toMatchObject({ outdated: 0, inLine: 0 });
    const analyzed = before.models[0]!.calls;
    expect(before.models).toEqual([{ provider: 'mock', model: 'rules-v1', calls: analyzed }]);

    // Switching alone leaves the earlier results where they are.
    await request(ctx.app).put('/api/settings/provider').send({ id: 'gemini' }).expect(200);
    const switched = (await request(ctx.app).get('/api/analysis?range=7d')).body as AnalysisResponse;
    expect(switched).toMatchObject({ active: { provider: 'gemini', model: 'gemini-test' }, outdated: analyzed });

    const doneBefore = (await ctx.queue.counts()).done;
    const queued = (await request(ctx.app).post('/api/analysis/reanalyze').send({ range: '7d' }).expect(200)).body as ReanalyzeResponse;
    expect(queued.queued).toBe(analyzed);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });

    const after = (await request(ctx.app).get('/api/analysis?range=7d')).body as AnalysisResponse;
    expect(after).toMatchObject({ outdated: 0, inLine: 0 });
    expect(after.models).toEqual([{ provider: 'gemini', model: 'gemini-test', calls: analyzed }]);
    expect((await ctx.queue.counts()).done).toBe(doneBefore);
    expect((await ctx.queue.counts()).failed).toBe(0);

    const list = (await request(ctx.app).get('/api/calls?range=7d&limit=200')).body as CallsResponse;
    expect(list.calls.filter((c) => c.provider).every((c) => c.provider === 'gemini')).toBe(true);
    // The dashboard numbers come from the new analysis.
    const insights = (await request(ctx.app).get('/api/insights?range=7d')).body as InsightsResponse;
    expect(insights.analyzedCalls).toBe(analyzed);

    expect(((await request(ctx.app).post('/api/analysis/reanalyze').send({ range: '7d' }).expect(200)).body as ReanalyzeResponse).queued).toBe(0);
  });

  it('keeps the earlier analysis of a call the new model fails on', async () => {
    const failing: InsightProvider = { ...stubGemini(), analyzeCall: async () => Promise.reject(new Error('quota exceeded')) };
    const ctx = createTestApp({ worker: true, providers: [new MockProvider(), failing] });
    await seedWeek(ctx);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });
    await request(ctx.app).put('/api/settings/provider').send({ id: 'gemini' }).expect(200);

    const queued = ((await request(ctx.app).post('/api/analysis/reanalyze').send({ range: '24h' }).expect(200)).body as ReanalyzeResponse).queued;
    expect(queued).toBeGreaterThan(0);
    await vi.waitFor(idle(ctx), { timeout: 10_000 });

    expect((await ctx.queue.counts()).failed).toBe(queued);
    const after = (await request(ctx.app).get('/api/analysis?range=24h')).body as AnalysisResponse;
    expect(after.models).toEqual([{ provider: 'mock', model: 'rules-v1', calls: queued }]);
    expect(after.outdated).toBe(queued);
  });

  it('rejects a bad range for the analysis endpoints', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/analysis?range=1y').expect(400);
    await request(app).post('/api/analysis/reanalyze').send({ range: '1y' }).expect(400);
    const defaulted = (await request(app).post('/api/analysis/reanalyze').send({}).expect(200)).body as ReanalyzeResponse;
    expect(defaulted.queued).toBe(0);
  });

  it('rejects bad query parameters', async () => {
    const { app } = createTestApp();
    await request(app).get('/api/insights?range=1y').expect(400);
  });
});
