/** The phone system a call came from. Only FreeSWITCH today; the field keeps call ids unique if another is added. */
export type Pbx = 'freeswitch';

/**
 * How the call ended from the AI agent's point of view.
 * Everything except "resolved" means the AI did not finish the call.
 */
export type CallOutcome =
  | 'resolved' // the AI agent finished the call on its own
  | 'handoff_answered' // moved to a human queue and a human answered
  | 'handoff_abandoned' // moved to a human queue, caller hung up while waiting
  | 'abandoned_ai'; // caller hung up while still talking to the AI

export type Language = 'he' | 'en' | 'ar';

export type Speaker = 'bot' | 'caller';

/** One call, normalized from a FreeSWITCH JSON CDR. */
export interface CallRecord {
  /** `${pbx}:${nativeId}`. */
  callId: string;
  pbx: Pbx;
  /** FreeSWITCH channel uuid. */
  nativeId: string;
  startedAt: string;
  endedAt: string;
  outcome: CallOutcome;
  /** Seconds the caller spent with the AI agent. */
  aiSec: number;
  /** Seconds the caller waited in the human queue. */
  queueWaitSec: number;
  /** Seconds a human agent spent on the call. */
  humanTalkSec: number;
  /** Which AI agent handled the call, as tagged on the channel. Null if the PBX did not say. */
  agentId: string | null;
  /** Source fields as received (phone numbers masked), shown in the drill-down. */
  raw: Record<string, string>;
}

export interface TranscriptTurn {
  index: number;
  speaker: Speaker;
  text: string;
  /** Seconds from the moment the AI answered. */
  atSec: number;
}

/** What the AI agent service sends when a call leaves the bot. */
export interface Transcript {
  callId: string;
  pbx: Pbx;
  nativeId: string;
  language: Language;
  /** The AI agent profile that talked to the caller, e.g. "residential". */
  agentId: string;
  /** The model behind that agent, e.g. a small fast model or a large one. */
  agentModel: string;
  botVersion: string;
  turns: TranscriptTurn[];
}
