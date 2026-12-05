import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { Store, UpsertResult } from './types.js';

/** In-process store for tests and `npm run dev`. Same behavior as the Postgres store. */
export class MemoryStore implements Store {
  private readonly calls = new Map<string, CallRecord>();
  private readonly transcripts = new Map<string, Transcript>();
  private readonly settings = new Map<string, string>();

  async init(): Promise<void> {}

  async close(): Promise<void> {}

  async upsertCall(call: CallRecord): Promise<UpsertResult> {
    const created = !this.calls.has(call.callId);
    this.calls.set(call.callId, structuredClone(call));
    return { created };
  }

  async upsertTranscript(transcript: Transcript): Promise<UpsertResult> {
    const created = !this.transcripts.has(transcript.callId);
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
