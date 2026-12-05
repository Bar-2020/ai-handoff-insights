import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallRecord } from '../../shared/types/call.types.js';
import { createRng } from '../../shared/scenarios/random.js';
import { AmiClient } from '../../server/ingest/amiClient.js';
import { AsteriskCallTracker } from '../../server/ingest/asteriskEvents.js';
import { buildAmiEvents } from '../../simulator/asterisk/amiEvents.js';
import { AmiServer } from '../../simulator/asterisk/amiServer.js';
import { createSimCall } from '../../simulator/callModel.js';

const cleanup: Array<() => unknown> = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0)) await fn();
});

async function setup(secret: string) {
  const server = new AmiServer({ username: 'insights', secret: 's3cret' });
  const port = await server.listen(0, '127.0.0.1');
  const client = new AmiClient({ host: '127.0.0.1', port, username: 'insights', secret, maxBackoffMs: 100 });
  cleanup.push(() => client.stop(), () => server.close());
  const tracker = new AsteriskCallTracker();
  const calls = new Map<string, CallRecord>();
  client.onEvent((event) => {
    const call = tracker.handle(event);
    if (call) calls.set(call.callId, call);
  });
  client.start();
  return { server, client, calls };
}

describe('Asterisk simulator over AMI', () => {
  it('delivers calls the app maps back correctly', async () => {
    const { server, client, calls } = await setup('s3cret');
    await vi.waitFor(() => expect(client.status).toBe('connected'));

    const rng = createRng(21);
    const sims = Array.from({ length: 50 }, (_, i) => createSimCall({ pbx: 'asterisk', rng, startedAt: 1_764_936_000 + i }));
    for (const sim of sims) for (const event of buildAmiEvents(sim)) server.publish(event);

    await vi.waitFor(() => expect(calls.size).toBe(50));
    for (const sim of sims) {
      const call = calls.get(`asterisk:${sim.nativeId}`)!;
      expect(call.outcome).toBe(sim.outcome);
      expect(call.agentId).toBe(sim.aiAgent.id);
      expect(call.aiSec).toBe(sim.aiEndedAt - sim.answeredAt);
      if (sim.agentAnsweredAt !== null) expect(call.humanTalkSec).toBe(sim.endedAt - sim.agentAnsweredAt);
    }
  });

  it('refuses a wrong secret', async () => {
    const { server, client } = await setup('wrong');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(client.status).not.toBe('connected');
    expect(server.clientCount).toBe(0);
  });

  it('only sends the event classes a client asked for', async () => {
    const server = new AmiServer({ username: 'u', secret: 's' });
    const port = await server.listen(0, '127.0.0.1');
    const client = new AmiClient({ host: '127.0.0.1', port, username: 'u', secret: 's', events: 'cdr' });
    cleanup.push(() => client.stop(), () => server.close());
    const received: string[] = [];
    client.onEvent((e) => received.push(e.Event ?? ''));
    client.start();
    await vi.waitFor(() => expect(client.status).toBe('connected'));
    server.publish({ Event: 'QueueCallerJoin', Privilege: 'agent,all', Uniqueid: '1.1' });
    server.publish({ Event: 'Cdr', Privilege: 'cdr,all', UniqueID: '1.1' });
    await vi.waitFor(() => expect(received).toContain('Cdr'));
    expect(received).not.toContain('QueueCallerJoin');
  });
});
