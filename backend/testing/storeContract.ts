import { describe, expect, it } from 'vitest';
import type { Store } from '../store/types.js';
import { makeCall, makeInsight, makeTranscript } from './factories.js';

/** Behavior every Store must have. Run against the memory store and, when available, Postgres. */
export function describeStoreContract(name: string, createStore: () => Promise<Store>): void {
  describe(`${name}: calls and transcripts`, () => {
    it('upserts a call idempotently', async () => {
      const store = await createStore();
      expect(await store.upsertCall(makeCall())).toEqual({ created: true });
      expect(await store.upsertCall(makeCall({ humanTalkSec: 99 }))).toEqual({ created: false });
      expect((await store.getCall('freeswitch:a1b2c3'))?.humanTalkSec).toBe(99);
    });

    it('stores transcripts by call id', async () => {
      const store = await createStore();
      await store.upsertTranscript(makeTranscript());
      const transcript = await store.getTranscript('freeswitch:a1b2c3');
      expect(transcript?.turns).toHaveLength(3);
      expect(await store.getTranscript('freeswitch:missing')).toBeNull();
    });

    it('saves one insight per call, first write wins', async () => {
      const store = await createStore();
      await store.upsertCall(makeCall());
      expect(await store.saveInsight(makeInsight({ category: 'missing_knowledge' }))).toEqual({ created: true });
      expect(await store.saveInsight(makeInsight({ category: 'other' }))).toEqual({ created: false });
      expect((await store.getInsight('freeswitch:a1b2c3'))?.category).toBe('missing_knowledge');
      const between = await store.insightsBetween(new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z'));
      expect(between).toHaveLength(1);
    });

    it('replaces the insight when asked, keeping one per call', async () => {
      const store = await createStore();
      await store.upsertCall(makeCall());
      await store.saveInsight(makeInsight({ provider: 'mock', model: 'rules-v1' }));
      await store.replaceInsight(
        makeInsight({ provider: 'gemini', model: 'gemini-test', category: 'misunderstanding', detail: 'Misheard the plan name', analyzedAt: '2026-12-01T11:00:00.000Z' }),
      );
      expect(await store.getInsight('freeswitch:a1b2c3')).toMatchObject({
        provider: 'gemini',
        model: 'gemini-test',
        category: 'misunderstanding',
        detail: 'Misheard the plan name',
        analyzedAt: '2026-12-01T11:00:00.000Z',
      });
      const between = await store.insightsBetween(new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z'));
      expect(between).toHaveLength(1);
      // The call has an insight, so it is not waiting for analysis.
      await store.upsertTranscript(makeTranscript());
      expect(await store.callsAwaitingAnalysis(10)).toEqual([]);
    });

    it('lists complete, unanalyzed calls the AI did not finish', async () => {
      const store = await createStore();
      await store.upsertCall(makeCall({ nativeId: 'ready' }));
      await store.upsertTranscript(makeTranscript({ nativeId: 'ready' }));
      await store.upsertCall(makeCall({ nativeId: 'no-transcript' }));
      await store.upsertCall(makeCall({ nativeId: 'resolved', outcome: 'resolved' }));
      await store.upsertTranscript(makeTranscript({ nativeId: 'resolved' }));
      await store.upsertCall(makeCall({ nativeId: 'done' }));
      await store.upsertTranscript(makeTranscript({ nativeId: 'done' }));
      await store.saveInsight(makeInsight({ callId: 'freeswitch:done' }));
      expect(await store.callsAwaitingAnalysis(10)).toEqual(['freeswitch:ready']);
    });

    it('pages through calls awaiting analysis', async () => {
      const store = await createStore();
      for (const id of ['p3', 'p1', 'p2']) {
        await store.upsertCall(makeCall({ nativeId: id }));
        await store.upsertTranscript(makeTranscript({ nativeId: id }));
      }
      expect(await store.callsAwaitingAnalysis(2)).toEqual(['freeswitch:p1', 'freeswitch:p2']);
      expect(await store.callsAwaitingAnalysis(2, 'freeswitch:p2')).toEqual(['freeswitch:p3']);
    });

    it('reports the model behind each AI agent', async () => {
      const store = await createStore();
      await store.upsertTranscript(makeTranscript({ nativeId: 'a', agentId: 'residential', agentModel: 'small' }));
      await store.upsertTranscript(makeTranscript({ nativeId: 'b', agentId: 'business', agentModel: 'large' }));
      expect(await store.agentModels()).toEqual({ residential: 'small', business: 'large' });
    });

    it('reports the model from the latest transcript, even when an old one is resent', async () => {
      const store = await createStore();
      await store.upsertTranscript(makeTranscript({ nativeId: 'old', agentId: 'residential', agentModel: 'small-v1' }));
      await store.upsertTranscript(makeTranscript({ nativeId: 'new', agentId: 'residential', agentModel: 'small-v2' }));
      await new Promise((resolve) => setTimeout(resolve, 5));
      await store.upsertTranscript(makeTranscript({ nativeId: 'old', agentId: 'residential', agentModel: 'small-v1' }));
      expect(await store.agentModels()).toEqual({ residential: 'small-v1' });
    });

    it('runs a locked task in one place at a time', async () => {
      const store = await createStore();
      let release!: () => void;
      const first = store.withLock('summary', () => new Promise<string>((resolve) => (release = () => resolve('first'))));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(await store.withLock('summary', async () => 'second')).toBeNull();
      release();
      expect(await first).toBe('first');
      expect(await store.withLock('summary', async () => 'third')).toBe('third');
    });

    it('keeps settings', async () => {
      const store = await createStore();
      expect(await store.getSetting('provider')).toBeNull();
      await store.setSetting('provider', 'gemini');
      await store.setSetting('provider', 'openai');
      expect(await store.getSetting('provider')).toBe('openai');
    });

    it('lists calls in a time window', async () => {
      const store = await createStore();
      await store.upsertCall(makeCall({ nativeId: 'early', startedAt: '2026-12-01T08:00:00.000Z' }));
      await store.upsertCall(makeCall({ nativeId: 'inside', startedAt: '2026-12-01T10:00:00.000Z' }));
      await store.upsertCall(makeCall({ nativeId: 'late', startedAt: '2026-12-01T12:00:00.000Z' }));
      const calls = await store.callsBetween(
        new Date('2026-12-01T09:00:00.000Z'),
        new Date('2026-12-01T12:00:00.000Z'),
      );
      expect(calls.map((c) => c.nativeId)).toEqual(['inside']);
    });
  });
}
