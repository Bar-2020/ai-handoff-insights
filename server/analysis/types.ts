import type { CallOutcome, Language, TranscriptTurn } from '../../shared/types/call.types.js';
import type { FailureCategory, TimeRange, Topic } from '../../shared/types/insight.types.js';

/** What a provider sees for one call. The transcript is already redacted. */
export interface AnalyzeInput {
  callId: string;
  language: Language;
  outcome: CallOutcome;
  agentId: string;
  agentModel: string;
  aiSec: number;
  turns: TranscriptTurn[];
}

/** One (reason, topic) group with numbers computed in code. */
export interface SummaryGroup {
  category: FailureCategory;
  topic: Topic;
  calls: number;
  humanMinutes: number;
  /** Short redacted quotes from those calls. */
  quotes: string[];
  /** Per-call fix ideas from the analysis, to be merged into one action. */
  fixIdeas: string[];
}

export interface SummaryInput {
  range: TimeRange;
  totalCalls: number;
  analyzedCalls: number;
  containmentPercent: number;
  groups: SummaryGroup[];
}

/** What a provider returns for the summary, before checks. */
export interface SummaryDraft {
  headline: string;
  fixes: Array<{ category: FailureCategory; topic: Topic; title: string; action: string }>;
}

export interface Prompt {
  system: string;
  user: string;
}
