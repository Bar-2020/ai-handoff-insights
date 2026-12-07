import { aiFinished } from '../../shared/taxonomy.js';
import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import { redactTranscript } from '../privacy/redact.js';
import { writtenBy } from './models.js';
import type { InsightProvider } from './providers/types.js';
import type { AnalyzeDeps, AnalyzeResult } from './types.js';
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

/**
 * The job handler: analyze a stored call with the active provider and save
 * the result. Safe to run twice for the same call.
 *
 * A call is skipped when the active model already analyzed it. A call that
 * another model analyzed earlier is analyzed again and its result replaced,
 * but only once the new result passed validation: if the new model fails,
 * the earlier result stays.
 */
export async function analyzeStoredCall(callId: string, deps: AnalyzeDeps): Promise<AnalyzeResult> {
  const [existing, provider] = await Promise.all([deps.store.getInsight(callId), deps.registry.active()]);
  if (existing && writtenBy(existing, provider)) return { status: 'skipped', reason: 'already analyzed' };
  const [call, transcript] = await Promise.all([deps.store.getCall(callId), deps.store.getTranscript(callId)]);
  if (!call || !transcript) throw new Error(`call ${callId} is missing its ${call ? 'transcript' : 'call record'}`);
  if (aiFinished(call.outcome)) return { status: 'skipped', reason: 'the AI finished this call' };

  const insight = await analyzeCall(call, transcript, provider, deps.timeoutMs);
  if (existing) {
    await deps.store.replaceInsight(insight);
    return { status: 'saved', insight };
  }
  const { created } = await deps.store.saveInsight(insight);
  return created ? { status: 'saved', insight } : { status: 'skipped', reason: 'saved by another worker' };
}
