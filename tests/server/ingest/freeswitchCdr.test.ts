import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapFreeswitchCdr, readFreeswitchBody } from '../../../server/ingest/freeswitchCdr.js';
import type { FreeswitchCdr } from '../../../server/ingest/types.js';

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8');
const rawJson = () => JSON.parse(fixture('freeswitch-cdr.json')) as FreeswitchCdr;

function mapOk(cdr: FreeswitchCdr) {
  const result = mapFreeswitchCdr(cdr);
  if (!result.ok) throw new Error(result.reason);
  return result.value;
}

describe('readFreeswitchBody', () => {
  it('reads raw JSON (encode=false)', () => {
    expect(readFreeswitchBody(fixture('freeswitch-cdr.json')).switchname).toBe('fs-prod-01');
  });

  it('reads the form body (encode=true)', () => {
    expect(readFreeswitchBody(fixture('freeswitch-cdr.form.txt')).switchname).toBe('fs-prod-01');
  });

  it('reads an already parsed form field', () => {
    expect(readFreeswitchBody({ cdr: fixture('freeswitch-cdr.json') }).switchname).toBe('fs-prod-01');
  });

  it('rejects junk', () => {
    expect(() => readFreeswitchBody('not json')).toThrow();
  });
});

describe('mapFreeswitchCdr', () => {
  it('maps a handoff that a human answered', () => {
    const call = mapOk(rawJson());
    expect(call).toMatchObject({
      callId: 'freeswitch:7f3c2a10-8b1e-4c55-9a0d-2f6e4b1c9d07',
      pbx: 'freeswitch',
      startedAt: '2025-12-05T12:00:00.000Z',
      endedAt: '2025-12-05T12:03:35.000Z',
      outcome: 'handoff_answered',
      aiSec: 51,
      queueWaitSec: 18,
      humanTalkSec: 145,
      agentId: 'residential',
    });
  });

  it('gives the same result for URL-encoded values', () => {
    const fromForm = mapOk(readFreeswitchBody(fixture('freeswitch-cdr.form.txt')));
    expect(fromForm).toEqual(mapOk(rawJson()));
  });

  it('masks the caller and the dialled number', () => {
    const raw = mapOk(rawJson()).raw;
    expect(raw.caller_id_number).toBe('*******567');
    expect(raw.destination_number).toBe('*******500');
  });

  it('detects a caller who gave up in the queue', () => {
    const cdr = rawJson();
    const vars = cdr.variables!;
    delete vars.cc_queue_answered_epoch;
    delete vars.cc_queue_terminated_epoch;
    vars.cc_queue_canceled_epoch = '1764936100';
    vars.cc_cause = 'Cancel';
    vars.end_epoch = '1764936100';
    const call = mapOk(cdr);
    expect(call.outcome).toBe('handoff_abandoned');
    expect(call.queueWaitSec).toBe(48);
    expect(call.humanTalkSec).toBe(0);
  });

  it('uses ai_outcome when there was no queue', () => {
    const cdr = rawJson();
    for (const key of Object.keys(cdr.variables!)) if (key.startsWith('cc_')) delete cdr.variables![key];
    cdr.variables!.ai_outcome = 'resolved';
    expect(mapOk(cdr).outcome).toBe('resolved');
    cdr.variables!.ai_outcome = 'caller_hangup';
    expect(mapOk(cdr).outcome).toBe('abandoned_ai');
    delete cdr.variables!.ai_outcome;
    expect(mapOk(cdr).outcome).toBe('abandoned_ai'); // recv_bye: the caller hung up
  });

  it('ignores the agent leg', () => {
    const cdr = rawJson();
    cdr.channel_data!.direction = 'outbound';
    expect(mapFreeswitchCdr(cdr)).toEqual({ ok: false, reason: 'b-leg ignored' });
  });

  it('falls back to callflow times', () => {
    const cdr = rawJson();
    delete cdr.variables!.start_epoch;
    delete cdr.variables!.end_epoch;
    delete cdr.variables!.answer_epoch;
    delete cdr.variables!.cc_queue_terminated_epoch;
    const call = mapOk(cdr);
    expect(call.startedAt).toBe('2025-12-05T12:00:00.105Z');
    // Callflow times are in microseconds; spans are stored as whole seconds (integer columns).
    for (const span of [call.aiSec, call.queueWaitSec, call.humanTalkSec]) expect(Number.isInteger(span)).toBe(true);
  });
});
