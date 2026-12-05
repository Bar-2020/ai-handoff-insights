import type { CallRecord, Transcript } from '../../shared/types/call.types.js';

export interface UpsertResult {
  /** True when this id was seen for the first time. */
  created: boolean;
}

export interface CallStore {
  /** Insert or replace a call record. Safe to call twice with the same record. */
  upsertCall(call: CallRecord): Promise<UpsertResult>;
  /** Insert or replace a transcript. Safe to call twice with the same transcript. */
  upsertTranscript(transcript: Transcript): Promise<UpsertResult>;
  getCall(callId: string): Promise<CallRecord | null>;
  getTranscript(callId: string): Promise<Transcript | null>;
  /** Calls that started in [from, to). */
  callsBetween(from: Date, to: Date): Promise<CallRecord[]>;
}

/** Small key/value settings, e.g. the active AI provider. */
export interface SettingsStore {
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
}

export interface Store extends CallStore, SettingsStore {
  init(): Promise<void>;
  close(): Promise<void>;
}
