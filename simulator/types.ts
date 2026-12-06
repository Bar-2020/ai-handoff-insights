import type { AiAgentProfile, GeneratedScenario, Rng, ScenarioTemplate } from '../shared/scenarios/types.js';
import type { CallOutcome, Pbx } from '../shared/types/call.types.js';

export interface SimTurn {
  speaker: 'bot' | 'caller';
  text: string;
  /** Seconds after the AI answered. */
  atSec: number;
}

/** A finished call with consistent timestamps (epoch seconds), ready to render as a FreeSWITCH CDR. */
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
  ingestUrl: string;
  ingestToken: string;
  callsPerMinute: number;
  backfillDays: number;
  backfillPerDay: number;
  seed: number;
  /** Send `cdr=` form bodies (encode=true) or raw JSON. */
  cdrEncoding: 'form' | 'json';
}

export interface PostOptions {
  headers: Record<string, string>;
  body: string;
  /** Extra attempts after the first, like mod_json_cdr's `retries` setting. */
  retries?: number;
  delayMs?: number;
}

export interface TranscriptSenderOptions {
  url: string;
  token: string;
}

export interface CreateCallOptions {
  rng: Rng;
  /** Epoch seconds. */
  startedAt: number;
  weightOf?: (template: ScenarioTemplate) => number;
}

export interface EncodedCdr {
  body: string;
  contentType: string;
}

export interface CdrSenderOptions {
  /** mod_json_cdr `url` setting. */
  url: string;
  /** mod_json_cdr `cred` setting is "user:password"; the app checks the password. */
  token: string;
  encoding: 'form' | 'json';
}
