import type { Language } from './call.types.js';

export type FailureCategory =
  | 'missing_knowledge'
  | 'missing_action'
  | 'misunderstanding'
  | 'customer_requested_human'
  | 'emotional_complaint'
  | 'policy_required'
  | 'loop_stuck'
  | 'other';

export type Topic =
  | 'fiber_prices'
  | 'billing_refund'
  | 'router_setup'
  | 'internet_outage'
  | 'cancellation'
  | 'moving_address'
  | 'technician_appointment'
  | 'other';

/**
 * Planned: the handoff was the right move (policy or the caller's wish).
 * Forced: the AI could have finished the call with a fix.
 */
export type HandoffType = 'planned' | 'forced';

/** The fields an LLM fills in for one call, before validation. */
export interface InsightDraft {
  category: FailureCategory;
  topic: Topic;
  failureTurn: number;
  evidenceQuote: string;
  /**
   * The specific gap behind the reason, as a short English phrase: the fact
   * that was missing, the action the AI could not take, what it misread.
   * Calls with the same gap should get the same words, so they can be counted.
   */
  detail: string;
  rootCause: string;
  suggestedFix: string;
  confidence: number;
}

/** A validated analysis of one call the AI did not finish. */
export interface CallInsight extends InsightDraft {
  callId: string;
  /** Language of the call, so quotes can be shown right-to-left when needed. */
  language: Language;
  handoffType: HandoffType;
  provider: string;
  model: string;
  analyzedAt: string;
}

export type SummarySource = 'llm' | 'template';

export interface FixSuggestion {
  category: FailureCategory;
  topic: Topic;
  title: string;
  action: string;
  calls: number;
  humanMinutes: number;
  exampleQuote: string;
  exampleCallId: string;
}

/** The "top fixes" text, refreshed on a schedule. */
export interface Summary {
  range: TimeRange;
  /** Agent the summary is about, or null for all agents. */
  agent: string | null;
  generatedAt: string;
  source: SummarySource;
  provider: string;
  model: string;
  headline: string;
  fixes: FixSuggestion[];
}

export type TimeRange = '24h' | '7d' | '30d';
