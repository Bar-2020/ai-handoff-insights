import { aiFinished } from '../../shared/taxonomy.js';
import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { Store, UpsertResult } from '../store/types.js';
import type { JobQueue } from './types.js';

/** A call needs analysis once we have both halves and the AI did not finish it. */
export function needsAnalysis(call: CallRecord | null, transcript: Transcript | null): boolean {
  return Boolean(call && transcript && !aiFinished(call.outcome));
}

export interface IngestResult extends UpsertResult {
  queued: boolean;
}

/**
 * Saves what the PBX and the AI agent send, then queues the call for
 * analysis when it is complete. The record and transcript can arrive in
 * either order, so both paths check.
 */
export class Ingest {
  constructor(
    private readonly store: Store,
    private readonly queue: JobQueue,
  ) {}

  async call(call: CallRecord): Promise<IngestResult> {
    const result = await this.store.upsertCall(call);
    return { ...result, queued: await this.queueIfReady(call.callId) };
  }

  async transcript(transcript: Transcript): Promise<IngestResult> {
    const result = await this.store.upsertTranscript(transcript);
    return { ...result, queued: await this.queueIfReady(transcript.callId) };
  }

  private async queueIfReady(callId: string): Promise<boolean> {
    const [call, transcript] = await Promise.all([this.store.getCall(callId), this.store.getTranscript(callId)]);
    if (!needsAnalysis(call, transcript)) return false;
    return this.queue.enqueue(callId);
  }
}
