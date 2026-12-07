import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight, Summary } from '../../shared/types/insight.types.js';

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
  /** Model name per AI agent id, as reported in transcripts. */
  agentModels(): Promise<Record<string, string>>;
  /**
   * Ids of calls with a transcript, not finished by the AI, and no insight yet,
   * in call id order. Pass the last id of a page as `afterCallId` to get the next one.
   */
  callsAwaitingAnalysis(limit: number, afterCallId?: string): Promise<string[]>;
}

export interface InsightStore {
  /** First write wins: a second analysis of the same call is ignored. */
  saveInsight(insight: CallInsight): Promise<UpsertResult>;
  /** Overwrites the call's insight. Used when a call is analyzed again by another model. */
  replaceInsight(insight: CallInsight): Promise<void>;
  getInsight(callId: string): Promise<CallInsight | null>;
  /** Insights for calls that started in [from, to). */
  insightsBetween(from: Date, to: Date): Promise<CallInsight[]>;
}

/** A summary plus the fingerprint of the input it was written from. */
export interface StoredSummary extends Summary {
  signature: string;
}

export interface SummaryStore {
  getSummary(key: string): Promise<StoredSummary | null>;
  saveSummary(key: string, summary: StoredSummary): Promise<void>;
}

/** Small key/value settings, e.g. the active AI provider. */
export interface SettingsStore {
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
}

/** Runs a task in only one app copy at a time. */
export interface LockStore {
  /** Runs fn if the named lock is free; returns null without running it if another copy holds it. */
  withLock<T>(name: string, fn: () => Promise<T>): Promise<T | null>;
}

export interface Store extends CallStore, InsightStore, SummaryStore, SettingsStore, LockStore {
  init(): Promise<void>;
  close(): Promise<void>;
}

export type PgRow = Record<string, unknown>;
