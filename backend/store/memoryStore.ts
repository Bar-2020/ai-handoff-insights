import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import type { Store, StoredSummary, UpsertResult } from './types.js';

/** In-process store for tests and `npm run dev`. Same behavior as the Postgres store. */
export class MemoryStore implements Store {
  private readonly calls = new Map<string, CallRecord>();
  private readonly transcripts = new Map<string, Transcript>();
  private readonly insights = new Map<string, CallInsight>();
  private readonly summaries = new Map<string, StoredSummary>();
  private readonly settings = new Map<string, string>();
  private readonly locks = new Set<string>();

  async init(): Promise<void> {}

  async close(): Promise<void> {}

  async upsertCall(call: CallRecord): Promise<UpsertResult> {
    const created = !this.calls.has(call.callId);
    this.calls.set(call.callId, structuredClone(call));
    return { created };
  }

  async upsertTranscript(transcript: Transcript): Promise<UpsertResult> {
    const created = !this.transcripts.has(transcript.callId);
    // Re-insert so iteration order is "last received", which agentModels relies on (like received_at in Postgres).
    this.transcripts.delete(transcript.callId);
    this.transcripts.set(transcript.callId, structuredClone(transcript));
    return { created };
  }

  async getCall(callId: string): Promise<CallRecord | null> {
    const call = this.calls.get(callId);
    return call ? structuredClone(call) : null;
  }

  async getTranscript(callId: string): Promise<Transcript | null> {
    const transcript = this.transcripts.get(callId);
    return transcript ? structuredClone(transcript) : null;
  }

  async saveInsight(insight: CallInsight): Promise<UpsertResult> {
    if (this.insights.has(insight.callId)) return { created: false };
    this.insights.set(insight.callId, structuredClone(insight));
    return { created: true };
  }

  async replaceInsight(insight: CallInsight): Promise<void> {
    this.insights.set(insight.callId, structuredClone(insight));
  }

  async getInsight(callId: string): Promise<CallInsight | null> {
    const insight = this.insights.get(callId);
    return insight ? structuredClone(insight) : null;
  }

  async insightsBetween(from: Date, to: Date): Promise<CallInsight[]> {
    const calls = await this.callsBetween(from, to);
    return calls.flatMap((call) => {
      const insight = this.insights.get(call.callId);
      return insight ? [structuredClone(insight)] : [];
    });
  }

  async agentModels(): Promise<Record<string, string>> {
    const models: Record<string, string> = {};
    for (const transcript of this.transcripts.values()) models[transcript.agentId] = transcript.agentModel;
    return models;
  }

  async callsAwaitingAnalysis(limit: number, afterCallId = ''): Promise<string[]> {
    return [...this.calls.values()]
      .filter((call) => call.callId > afterCallId)
      .filter((call) => call.outcome !== 'resolved' && this.transcripts.has(call.callId) && !this.insights.has(call.callId))
      .map((call) => call.callId)
      .sort()
      .slice(0, limit);
  }

  async getSummary(key: string): Promise<StoredSummary | null> {
    const summary = this.summaries.get(key);
    return summary ? structuredClone(summary) : null;
  }

  async saveSummary(key: string, summary: StoredSummary): Promise<void> {
    this.summaries.set(key, structuredClone(summary));
  }

  async withLock<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
    if (this.locks.has(name)) return null;
    this.locks.add(name);
    try {
      return await fn();
    } finally {
      this.locks.delete(name);
    }
  }

  async getSetting(key: string): Promise<string | null> {
    return this.settings.get(key) ?? null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    this.settings.set(key, value);
  }

  async callsBetween(from: Date, to: Date): Promise<CallRecord[]> {
    const fromMs = from.getTime();
    const toMs = to.getTime();
    return [...this.calls.values()]
      .filter((call) => {
        const started = Date.parse(call.startedAt);
        return started >= fromMs && started < toMs;
      })
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
      .map((call) => structuredClone(call));
  }
}
