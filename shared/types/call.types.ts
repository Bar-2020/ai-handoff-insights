export type Pbx = 'freeswitch' | 'asterisk';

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

/** One call, normalized from a FreeSWITCH JSON CDR or Asterisk AMI events. */
export interface CallRecord {
  /** `${pbx}:${nativeId}`, unique across both PBXs. */
  callId: string;
  pbx: Pbx;
  /** FreeSWITCH channel uuid or Asterisk UniqueID. */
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
  botVersion: string;
  turns: TranscriptTurn[];
}
