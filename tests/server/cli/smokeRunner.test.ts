import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRng } from '../../../shared/scenarios/random.js';
import { AsteriskCallTracker } from '../../../server/ingest/asteriskEvents.js';
import { runSmoke } from '../../../server/cli/smokeRunner.js';
import { buildTranscriptPayload } from '../../../simulator/aiBot.js';
import { buildAmiEvents } from '../../../simulator/asterisk/amiEvents.js';
import { createSimCall } from '../../../simulator/callModel.js';
import { buildFreeswitchCdr, encodeCdr } from '../../../simulator/freeswitch/cdrBuilder.js';
import { TEST_TOKEN, createTestApp } from '../../helpers/app.js';

let server: Server | undefined;
afterEach(() => server?.close());

function listen(app: ReturnType<typeof createTestApp>['app']): string {
  server = app.listen(0);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('smoke', () => {
  it('passes once both PBXs send calls and the worker has analyzed them', async () => {
    const ctx = createTestApp({ worker: true });
    const rng = createRng(5);
    const tracker = new AsteriskCallTracker();
    const recent = Math.floor(Date.now() / 1000) - 15 * 60;
    for (let i = 0; i < 20; i++) {
      const pbx = i % 2 ? 'asterisk' : 'freeswitch';
      const call = createSimCall({ pbx, rng, startedAt: recent });
      await request(ctx.app).post('/ingest/transcripts').set('Authorization', `Bearer ${TEST_TOKEN}`).send(buildTranscriptPayload(call));
      if (pbx === 'freeswitch') {
        const { body, contentType } = encodeCdr(buildFreeswitchCdr(call), 'json');
        await request(ctx.app).post('/ingest/freeswitch/cdr').set('Authorization', `Bearer ${TEST_TOKEN}`).set('Content-Type', contentType).send(body);
      } else {
        for (const event of buildAmiEvents(call)) {
          const record = tracker.handle(event);
          if (record) await ctx.ingest.call(record);
        }
      }
    }
    await vi.waitFor(async () => expect((await ctx.queue.counts()).pending).toBe(0));
    await ctx.summaries.refreshAll();

    const checks = await runSmoke({ baseUrl: listen(ctx.app), timeoutMs: 2000, intervalMs: 100 });
    expect(checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('fails with the reason when nothing has arrived', async () => {
    const ctx = createTestApp();
    const checks = await runSmoke({ baseUrl: listen(ctx.app), timeoutMs: 300, intervalMs: 100 });
    expect(checks.find((c) => c.name === 'FreeSWITCH calls arrive')).toMatchObject({ ok: false, detail: '0 in the last 30 min' });
  });

  it('reports an unreachable app', async () => {
    const checks = await runSmoke({ baseUrl: 'http://127.0.0.1:9', timeoutMs: 0, intervalMs: 100 });
    expect(checks).toEqual([expect.objectContaining({ name: 'app is up', ok: false })]);
  });
});
