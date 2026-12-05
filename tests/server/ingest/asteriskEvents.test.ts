import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AmiFramer } from '../../../shared/ami/protocol.js';
import type { AmiMessage } from '../../../shared/ami/types.js';
import { AsteriskCallTracker } from '../../../server/ingest/asteriskEvents.js';

function fixtureEvents(): AmiMessage[] {
  const text = readFileSync(new URL('../../fixtures/asterisk-ami.txt', import.meta.url), 'utf8');
  return new AmiFramer().push(text.replace(/\n/g, '\r\n'));
}

const byName = (events: AmiMessage[], name: string) => events.find((e) => e.Event === name)!;

describe('AsteriskCallTracker', () => {
  it('builds a call from queue events and the Cdr', () => {
    const tracker = new AsteriskCallTracker();
    const results = fixtureEvents().map((event) => tracker.handle(event));
    expect(results.slice(0, 3)).toEqual([null, null, null]);
    expect(results[3]).toMatchObject({
      callId: 'asterisk:1764936000.42',
      startedAt: '2025-12-05T12:00:00.000Z',
      endedAt: '2025-12-05T12:03:29.000Z',
      outcome: 'handoff_answered',
      aiSec: 51,
      queueWaitSec: 25,
      humanTalkSec: 132,
      agentId: 'business',
    });
  });

  it('masks numbers in the raw fields', () => {
    const tracker = new AsteriskCallTracker();
    const call = fixtureEvents().map((e) => tracker.handle(e)).at(-1)!;
    expect(call.raw.CallerID).toBe('"*******321" <*******321>');
    expect(call.raw['AgentComplete.Reason']).toBe('caller');
    expect(call.raw.Channel).toBe('PJSIP/trunk-0000002a');
  });

  it('masks dialled numbers in the destination, channels and dial arguments', () => {
    const tracker = new AsteriskCallTracker();
    const events = fixtureEvents().map((event) =>
      event.Event === 'Cdr'
        ? { ...event, Destination: '0521234567', DestinationChannel: 'SIP/0521234567-00000a1b', LastData: 'PJSIP/0521234567@trunk' }
        : event,
    );
    const call = events.map((e) => tracker.handle(e)).at(-1)!;
    expect(call.raw.Destination).toBe('*******567');
    expect(call.raw.DestinationChannel).toBe('SIP/*******567-00000a1b');
    expect(call.raw.LastData).toBe('PJSIP/*******567@trunk');
  });

  it('updates the call when a queue event arrives after the Cdr', () => {
    const events = fixtureEvents();
    const tracker = new AsteriskCallTracker();
    tracker.handle(byName(events, 'QueueCallerJoin'));
    tracker.handle(byName(events, 'AgentConnect'));
    const early = tracker.handle(byName(events, 'Cdr'))!;
    expect(early.humanTalkSec).toBe(0);
    const late = tracker.handle(byName(events, 'AgentComplete'))!;
    expect(late.humanTalkSec).toBe(132);
  });

  it('detects a caller who gave up in the queue', () => {
    const events = fixtureEvents();
    const tracker = new AsteriskCallTracker();
    tracker.handle(byName(events, 'QueueCallerJoin'));
    tracker.handle({ Event: 'QueueCallerAbandon', Uniqueid: '1764936000.42', Queue: 'support', HoldTime: '40' });
    const call = tracker.handle({ ...byName(events, 'Cdr'), DestinationChannel: '' })!;
    expect(call).toMatchObject({ outcome: 'handoff_abandoned', queueWaitSec: 40, humanTalkSec: 0 });
  });

  it('reads the AI outcome from UserField when there was no queue', () => {
    const cdr = {
      ...byName(fixtureEvents(), 'Cdr'),
      LastApplication: 'Stasis',
      DestinationChannel: '',
      UserField: 'ai_outcome=resolved',
    };
    expect(new AsteriskCallTracker().handle(cdr)?.outcome).toBe('resolved');
    expect(new AsteriskCallTracker().handle({ ...cdr, UserField: 'ai_outcome=caller_hangup' })?.outcome).toBe('abandoned_ai');
  });

  it('still maps a handoff from the Cdr alone', () => {
    const call = new AsteriskCallTracker().handle(byName(fixtureEvents(), 'Cdr'))!;
    expect(call.outcome).toBe('handoff_answered');
  });

  it('forgets calls that never got a Cdr', () => {
    let now = 0;
    const tracker = new AsteriskCallTracker(1000, () => now);
    tracker.handle(byName(fixtureEvents(), 'QueueCallerJoin'));
    now = 5000;
    const call = tracker.handle(byName(fixtureEvents(), 'Cdr'))!;
    expect(call.queueWaitSec).toBe(0); // queue facts were evicted
  });

  it('ignores unrelated events', () => {
    expect(new AsteriskCallTracker().handle({ Event: 'FullyBooted' })).toBeNull();
  });
});
