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
