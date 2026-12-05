import type { ScenarioLabel } from '../../shared/scenarios/types.js';
import type { CallRecord, Language, Transcript } from '../../shared/types/call.types.js';

/** One synthetic failed call with its ground-truth label. */
export interface EvalCase {
  call: CallRecord;
  transcript: Transcript;
  label: ScenarioLabel;
}

export interface EvalResult {
  callId: string;
  language: Language;
  label: ScenarioLabel;
  /** Null when the provider failed or its answer was rejected. */
  predicted: { category: string; topic: string; failureTurn: number } | null;
  error: string | null;
}

export interface Accuracy {
  total: number;
  correct: number;
}

export interface EvalReport {
  provider: string;
  model: string;
  cases: number;
  /** Answers that failed validation or errored. */
  rejected: number;
  category: Accuracy;
  topic: Accuracy;
  /** Failure turn within one turn of the label. */
  failureTurn: Accuracy;
  byCategory: Record<string, Accuracy>;
  byLanguage: Record<string, Accuracy>;
  /** Most common wrong answers, "expected -> got". */
  confusions: Array<{ pair: string; count: number }>;
}

export interface SmokeCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface SmokeOptions {
  baseUrl: string;
  /** How long to wait for every check to pass. */
  timeoutMs: number;
  intervalMs: number;
  fetchFn?: typeof fetch;
}
