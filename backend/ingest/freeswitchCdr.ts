import type { CallOutcome, CallRecord } from '../../shared/types/call.types.js';
import { maskNumber, maskPhones } from '../privacy/redact.js';
import type { FreeswitchCdr, MapResult } from './types.js';

/**
 * Reads the body mod_json_cdr POSTs at hangup.
 * encode=true sends `cdr=<urlencoded json>` (form), encode=false sends raw JSON.
 */
export function readFreeswitchBody(body: unknown): FreeswitchCdr {
  let value: unknown = body;
  if (Buffer.isBuffer(value)) value = value.toString('utf8');
  if (typeof value === 'string') {
    const trimmed = value.trim();
    value = trimmed.startsWith('cdr=')
      ? JSON.parse(decodeURIComponent(trimmed.slice(4).replace(/\+/g, ' ')))
      : JSON.parse(trimmed);
  }
  if (value && typeof value === 'object' && 'cdr' in value && typeof value.cdr === 'string') {
    value = JSON.parse(value.cdr);
  }
  if (!value || typeof value !== 'object') throw new Error('CDR body is not a JSON object');
  return value as FreeswitchCdr;
}

/** With encode-values=true every variable is URL-encoded. Decode only when it looks encoded. */
function decodeValue(value: string): string {
  if (!/%[0-9A-Fa-f]{2}/.test(value)) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function epoch(value: string | undefined): number | null {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** First variable that is set, so known spelling variants all work. */
function firstEpoch(vars: Record<string, string>, ...names: string[]): number | null {
  for (const name of names) {
    const value = epoch(vars[name]);
    if (value !== null) return value;
  }
  return null;
}

/** Callflow times are microseconds since epoch. */
function microEpoch(value: string | undefined): number | null {
  const micro = Number(value);
  return Number.isFinite(micro) && micro > 0 ? micro / 1e6 : null;
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
/** Whole seconds: the callflow fallback gives fractional epochs, and the store keeps integers. */
const span = (from: number | null, to: number | null) => (from !== null && to !== null ? Math.max(0, Math.round(to - from)) : 0);

const RAW_FIELDS = [
  'uuid',
  'caller_id_number',
  'destination_number',
  'start_stamp',
  'answer_stamp',
  'end_stamp',
  'duration',
  'billsec',
  'hangup_cause',
  'sip_hangup_disposition',
  'ai_outcome',
  'ai_agent',
  'ai_bot_version',
  'cc_queue',
  'cc_agent',
  'cc_cause',
  'cc_cancel_reason',
  'cc_queue_joined_epoch',
  'cc_queue_answered_epoch',
  'cc_queue_terminated_epoch',
  'cc_queue_canceled_epoch',
];

function decideOutcome(vars: Record<string, string>, queueJoined: number | null, agentAnswered: number | null): CallOutcome {
  if (queueJoined !== null) return agentAnswered !== null ? 'handoff_answered' : 'handoff_abandoned';
  // The AI agent sets ai_outcome on the channel before it ends its part of the call.
  if (vars.ai_outcome === 'resolved') return 'resolved';
  if (vars.ai_outcome === 'caller_hangup') return 'abandoned_ai';
  // Fallback: who hung up. recv_bye / recv_cancel means the caller did.
  const disposition = vars.sip_hangup_disposition ?? '';
  return disposition.startsWith('recv_') ? 'abandoned_ai' : 'resolved';
}

export function mapFreeswitchCdr(cdr: FreeswitchCdr): MapResult<CallRecord> {
  // json_cdr posts B-legs too when log-b-leg is on. The agent leg is outbound; we only want the caller.
  if (cdr.channel_data?.direction === 'outbound') return { ok: false, reason: 'b-leg ignored' };

  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(cdr.variables ?? {})) vars[key] = decodeValue(String(value));

  const callflow = Array.isArray(cdr.callflow) ? cdr.callflow[0] : cdr.callflow;
  const nativeId = vars.uuid ?? callflow?.caller_profile?.uuid;
  if (!nativeId) return { ok: false, reason: 'missing uuid' };

  const start = epoch(vars.start_epoch) ?? microEpoch(callflow?.times?.created_time);
  const end = epoch(vars.end_epoch) ?? microEpoch(callflow?.times?.hangup_time);
  if (start === null || end === null) return { ok: false, reason: 'missing start or end time' };
  const answer = epoch(vars.answer_epoch) ?? start;

  const queueJoined = firstEpoch(vars, 'cc_queue_joined_epoch');
  const agentAnswered = firstEpoch(vars, 'cc_queue_answered_epoch', 'cc_queue_answer_epoch');
  const queueLeft = firstEpoch(vars, 'cc_queue_terminated_epoch', 'cc_queue_canceled_epoch') ?? end;

  const raw: Record<string, string> = {};
  for (const field of RAW_FIELDS) {
    const value = vars[field];
    if (value === undefined) continue;
    // Both ends of the call can be a customer's number (destination_number is, on outbound calls).
    raw[field] = field === 'caller_id_number' ? maskNumber(value) : field === 'destination_number' ? maskPhones(value) : value;
  }

  return {
    ok: true,
    value: {
      callId: `freeswitch:${nativeId}`,
      pbx: 'freeswitch',
      nativeId,
      startedAt: iso(start),
      endedAt: iso(end),
      outcome: decideOutcome(vars, queueJoined, agentAnswered),
      aiSec: span(answer, queueJoined ?? end),
      queueWaitSec: queueJoined !== null ? span(queueJoined, agentAnswered ?? queueLeft) : 0,
      humanTalkSec: agentAnswered !== null ? span(agentAnswered, queueLeft) : 0,
      agentId: vars.ai_agent || null,
      raw,
    },
  };
}
