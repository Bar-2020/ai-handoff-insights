import { amiField } from '../../shared/ami/protocol.js';
import type { AmiMessage } from '../../shared/ami/types.js';
import type { CallOutcome, CallRecord } from '../../shared/types/call.types.js';
import { maskDialled } from '../privacy/redact.js';

/** Queue facts collected from AMI events before (or after) the Cdr arrives. */
interface QueueState {
  joined: boolean;
  answered: boolean;
  abandoned: boolean;
  holdSec: number;
  talkSec: number;
  raw: Record<string, string>;
}

interface TrackedCall {
  queue: QueueState;
  cdr: AmiMessage | null;
  touchedAt: number;
}

const QUEUE_EVENTS = new Set(['QueueCallerJoin', 'AgentConnect', 'AgentComplete', 'QueueCallerAbandon']);

/** CDR fields that can hold a caller's or a dialled number (as such, or inside a channel name or Dial() argument). */
const DIALLED_FIELDS = new Set(['Source', 'CallerID', 'Destination', 'Channel', 'DestinationChannel', 'LastData']);

const CDR_FIELDS = [
  'Source',
  'Destination',
  'DestinationContext',
  'CallerID',
  'Channel',
  'DestinationChannel',
  'LastApplication',
  'LastData',
  'StartTime',
  'AnswerTime',
  'EndTime',
  'Duration',
  'BillableSeconds',
  'Disposition',
  'UserField',
];

/** cdr_manager writes "YYYY-MM-DD HH:MM:SS" in the server's local time. We expect Asterisk to run in UTC. */
function parseCdrTime(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const int = (value: string | undefined) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** UserField is set by the AI agent through ARI, e.g. "ai_outcome=handoff;agent=residential;bot=v12". */
function parseUserField(value: string | undefined): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const pair of (value ?? '').split(';')) {
    const [key, ...rest] = pair.split('=');
    if (key?.trim()) fields[key.trim()] = rest.join('=').trim();
  }
  return fields;
}

/**
 * Joins queue events and the Cdr event of the same call (by Uniqueid).
 * The Cdr is the source of truth; queue events add waiting and talk time.
 * Events can arrive in any order, so every event after the Cdr returns an
 * updated record, and the store's upsert keeps the latest version.
 */
export class AsteriskCallTracker {
  private readonly calls = new Map<string, TrackedCall>();

  constructor(
    private readonly ttlMs = 15 * 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  handle(event: AmiMessage): CallRecord | null {
    this.evictStale();
    const name = event.Event ?? '';
    if (name !== 'Cdr' && !QUEUE_EVENTS.has(name)) return null;
    const uniqueId = amiField(event, 'Uniqueid');
    if (!uniqueId) return null;

    const tracked = this.track(uniqueId);
    if (name === 'Cdr') tracked.cdr = event;
    else this.applyQueueEvent(tracked.queue, name, event);

    return tracked.cdr ? buildRecord(uniqueId, tracked.cdr, tracked.queue) : null;
  }

  private track(uniqueId: string): TrackedCall {
    let tracked = this.calls.get(uniqueId);
    if (!tracked) {
      tracked = {
        queue: { joined: false, answered: false, abandoned: false, holdSec: 0, talkSec: 0, raw: {} },
        cdr: null,
        touchedAt: this.now(),
      };
      this.calls.set(uniqueId, tracked);
    }
    tracked.touchedAt = this.now();
    return tracked;
  }

  private applyQueueEvent(queue: QueueState, name: string, event: AmiMessage): void {
    queue.joined = true;
    if (event.Queue) queue.raw[`${name}.Queue`] = event.Queue;
    if (name === 'AgentConnect') {
      queue.answered = true;
      queue.holdSec = int(event.HoldTime);
      if (event.MemberName) queue.raw['AgentConnect.MemberName'] = event.MemberName;
      queue.raw['AgentConnect.HoldTime'] = String(queue.holdSec);
    }
    if (name === 'AgentComplete') {
      queue.answered = true;
      queue.holdSec = int(event.HoldTime);
      queue.talkSec = int(event.TalkTime);
      queue.raw['AgentComplete.TalkTime'] = String(queue.talkSec);
      if (event.Reason) queue.raw['AgentComplete.Reason'] = event.Reason;
    }
    if (name === 'QueueCallerAbandon') {
      queue.abandoned = true;
      queue.holdSec = int(event.HoldTime);
      queue.raw['QueueCallerAbandon.HoldTime'] = String(queue.holdSec);
    }
  }

  private evictStale(): void {
    const cutoff = this.now() - this.ttlMs;
    for (const [id, tracked] of this.calls) if (tracked.touchedAt < cutoff) this.calls.delete(id);
  }
}

function decideOutcome(cdr: AmiMessage, queue: QueueState, aiOutcome: string | undefined): CallOutcome {
  const wentToQueue = queue.joined || cdr.LastApplication === 'Queue';
  if (wentToQueue) {
    const answered = !queue.abandoned && (queue.answered || Boolean(cdr.DestinationChannel));
    return answered ? 'handoff_answered' : 'handoff_abandoned';
  }
  return aiOutcome === 'caller_hangup' ? 'abandoned_ai' : 'resolved';
}

function buildRecord(uniqueId: string, cdr: AmiMessage, queue: QueueState): CallRecord | null {
  const start = parseCdrTime(cdr.StartTime);
  const end = parseCdrTime(cdr.EndTime);
  if (!start || !end) return null;

  const userField = parseUserField(cdr.UserField);
  const outcome = decideOutcome(cdr, queue, userField.ai_outcome);
  const billable = int(cdr.BillableSeconds);
  // Billable time = AI part + queue wait + human talk, so the AI part is what is left.
  const humanTalkSec = outcome === 'handoff_answered' ? queue.talkSec : 0;
  const queueWaitSec = outcome.startsWith('handoff') ? queue.holdSec : 0;

  const raw: Record<string, string> = {};
  for (const field of CDR_FIELDS) {
    const value = cdr[field];
    if (value) raw[field] = DIALLED_FIELDS.has(field) ? maskDialled(value) : value;
  }
  Object.assign(raw, queue.raw);

  return {
    callId: `asterisk:${uniqueId}`,
    pbx: 'asterisk',
    nativeId: uniqueId,
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    outcome,
    aiSec: Math.max(0, billable - queueWaitSec - humanTalkSec),
    queueWaitSec,
    humanTalkSec,
    agentId: userField.agent || null,
    raw,
  };
}
