import type { AiAgentProfile } from '../shared/scenarios/agents.js';
import type { GeneratedScenario } from '../shared/scenarios/types.js';
import type { CallOutcome, Pbx } from '../shared/types/call.types.js';

export interface SimTurn {
  speaker: 'bot' | 'caller';
  text: string;
  /** Seconds after the AI answered. */
  atSec: number;
}

/** A finished call with consistent timestamps (epoch seconds), ready to render as CDR or AMI events. */
export interface SimCall {
  pbx: Pbx;
  nativeId: string;
  callerNumber: string;
  destination: string;
  scenario: GeneratedScenario;
  outcome: CallOutcome;
  turns: SimTurn[];
  botVersion: string;
  /** The AI agent profile that answered. */
  aiAgent: AiAgentProfile;
  queue: string;
  /** Extension of the human agent who answered after the handoff. */
  humanAgent: string | null;
  startedAt: number;
  answeredAt: number;
  /** When the AI's part ended: goodbye, transfer to the queue, or the caller hanging up. */
  aiEndedAt: number;
  queueJoinedAt: number | null;
  agentAnsweredAt: number | null;
  endedAt: number;
}

export interface SimulatorOptions {
  pbx: Pbx;
  ingestUrl: string;
  ingestToken: string;
  callsPerMinute: number;
  backfillDays: number;
  backfillPerDay: number;
  seed: number;
  /** FreeSWITCH only: send `cdr=` form bodies (encode=true) or raw JSON. */
  cdrEncoding: 'form' | 'json';
  /** Asterisk only: manager port and credentials the app logs in with. */
  amiPort: number;
  amiUsername: string;
  amiSecret: string;
}
