import type { z } from 'zod';
import type { AmiMessage } from '../../shared/ami/types.js';
import type { transcriptPayloadSchema } from './transcriptSchema.js';

/** Fields of a mod_json_cdr record that we read. FreeSWITCH sends every value as a string. */
export interface FreeswitchCdr {
  'core-uuid'?: string;
  switchname?: string;
  channel_data?: {
    direction?: string;
    state?: string;
  };
  variables?: Record<string, string>;
  callflow?: FreeswitchCallflow | FreeswitchCallflow[];
}

export interface FreeswitchCallflow {
  caller_profile?: {
    uuid?: string;
    caller_id_number?: string;
    destination_number?: string;
  };
  /** Microseconds since epoch, as strings. "0" when the event did not happen. */
  times?: Record<string, string>;
}

/** Result of mapping one inbound record. */
export type MapResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export interface AmiClientOptions {
  host: string;
  port: number;
  username: string;
  secret: string;
  /** Event classes to receive. Cdr events are class "cdr", queue events are class "agent". */
  events?: string;
  /** Keepalive interval. A missing Pong forces a reconnect. */
  pingMs?: number;
  /** Time allowed from connect to a successful Login before reconnecting. */
  loginTimeoutMs?: number;
  /** Max delay between reconnect attempts. */
  maxBackoffMs?: number;
  log?: (message: string) => void;
}

export type AmiClientStatus = 'connecting' | 'connected' | 'disconnected';

/** Queue facts collected from AMI events before (or after) the Cdr arrives. */
export interface QueueState {
  joined: boolean;
  answered: boolean;
  abandoned: boolean;
  holdSec: number;
  talkSec: number;
  raw: Record<string, string>;
}

export interface TrackedCall {
  queue: QueueState;
  cdr: AmiMessage | null;
  touchedAt: number;
}

export type AmiEventHandler = (event: AmiMessage) => void;

export type TranscriptPayload = z.infer<typeof transcriptPayloadSchema>;
