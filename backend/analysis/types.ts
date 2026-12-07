import type { CallOutcome, CallRecord, Language, Transcript, TranscriptTurn } from '../../shared/types/call.types.js';
import type { CallInsight, FailureCategory, TimeRange, Topic } from '../../shared/types/insight.types.js';
import type { Store, StoredSummary } from '../store/types.js';
import type { ProviderRegistry } from './providers/registry.js';
import type { InsightProvider } from './providers/types.js';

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
  /** The most common specific gaps, e.g. which prices were missing. */
  details: string[];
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

export interface InsightMeta {
  callId: string;
  language: Transcript['language'];
  provider: string;
  model: string;
  analyzedAt: string;
}

export interface Window {
  from: Date;
  to: Date;
  previousFrom: Date;
}

/** Calls seen so far for one gap, and the newest of them. */
export interface GapTally {
  count: number;
  newest: CallInsight;
}

export interface PeriodData {
  calls: CallRecord[];
  insights: CallInsight[];
}

export interface AggregateInput {
  range: TimeRange;
  agent: string | null;
  now: Date;
  current: PeriodData;
  previous: PeriodData;
  agentModels: Record<string, string>;
}

export interface AnalyzeDeps {
  store: Store;
  registry: ProviderRegistry;
  timeoutMs?: number;
}

export type AnalyzeResult = { status: 'saved'; insight: CallInsight } | { status: 'skipped'; reason: string };

export interface SchedulerDeps {
  store: Store;
  registry: ProviderRegistry;
  intervalMs: number;
  log?: (message: string) => void;
  now?: () => Date;
}

export interface SummaryRequest {
  range: TimeRange;
  agent: string | null;
  data: PeriodData;
  provider: InsightProvider;
  previous: StoredSummary | null;
  now: Date;
  timeoutMs?: number;
  log?: (message: string) => void;
}
