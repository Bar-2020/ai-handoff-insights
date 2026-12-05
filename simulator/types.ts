import type { Socket } from 'node:net';
import type { AiAgentProfile, GeneratedScenario, Rng, ScenarioTemplate } from '../shared/scenarios/types.js';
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
  pbx: Pbx;
  rng: Rng;
  /** Epoch seconds. */
  startedAt: number;
  weightOf?: (template: ScenarioTemplate) => number;
}

export interface AmiServerOptions {
  username: string;
  secret: string;
  /** Called after each successful login, e.g. to replay a backlog. */
  onLogin?: () => void;
  log?: (message: string) => void;
}

export interface AmiSession {
  socket: Socket;
  loggedIn: boolean;
  /** Event classes this session asked for. "on" means all. */
  classes: Set<string>;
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
