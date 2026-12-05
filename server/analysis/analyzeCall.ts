import { aiFinished } from '../../shared/taxonomy.js';
import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import { redactTranscript } from '../privacy/redact.js';
import type { Store } from '../store/types.js';
import type { ProviderRegistry } from './providers/registry.js';
import type { InsightProvider } from './providers/types.js';
import { validateInsight } from './validate.js';

/** One call through one provider: redact, ask, validate. Throws on any failure. */
export async function analyzeCall(
  call: CallRecord,
  transcript: Transcript,
  provider: InsightProvider,
  timeoutMs = 60_000,
): Promise<CallInsight> {
  const redacted = redactTranscript(transcript);
  const raw = await provider.analyzeCall(
    {
      callId: call.callId,
      language: transcript.language,
      outcome: call.outcome,
      agentId: call.agentId ?? transcript.agentId,
      agentModel: transcript.agentModel,
      aiSec: call.aiSec,
      turns: redacted.turns,
    },
    AbortSignal.timeout(timeoutMs),
  );
  // Validate against the redacted text: that is what the model saw, and what we store.
  return validateInsight(raw, redacted, {
    callId: call.callId,
    language: transcript.language,
    provider: provider.id,
    model: provider.model,
    analyzedAt: new Date().toISOString(),
  });
}

export interface AnalyzeDeps {
  store: Store;
  registry: ProviderRegistry;
  timeoutMs?: number;
}

export type AnalyzeResult = { status: 'saved'; insight: CallInsight } | { status: 'skipped'; reason: string };

/**
 * The job handler: analyze a stored call with the active provider and save
 * the result once. Safe to run twice for the same call.
 */
export async function analyzeStoredCall(callId: string, deps: AnalyzeDeps): Promise<AnalyzeResult> {
  if (await deps.store.getInsight(callId)) return { status: 'skipped', reason: 'already analyzed' };
  const [call, transcript] = await Promise.all([deps.store.getCall(callId), deps.store.getTranscript(callId)]);
  if (!call || !transcript) throw new Error(`call ${callId} is missing its ${call ? 'transcript' : 'call record'}`);
  if (aiFinished(call.outcome)) return { status: 'skipped', reason: 'the AI finished this call' };

  const insight = await analyzeCall(call, transcript, await deps.registry.active(), deps.timeoutMs);
  const { created } = await deps.store.saveInsight(insight);
  return created ? { status: 'saved', insight } : { status: 'skipped', reason: 'saved by another worker' };
}
