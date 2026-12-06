import type { CallOutcome, CallRecord, Language, Pbx, Transcript } from './call.types.js';
import type {
  CallInsight,
  FailureCategory,
  HandoffType,
  Summary,
  TimeRange,
  Topic,
} from './insight.types.js';
import type { JobCounts, JobInfo } from './job.types.js';

export interface Kpis {
  totalCalls: number;
  /** 0..1, share of calls the AI finished alone. */
  containmentRate: number;
  handoffsPer100: number;
  humanMinutes: number;
  /** 0..1, share of analyzed calls whose handoff was avoidable. */
  forcedShare: number;
}

export interface ReasonQuote {
  callId: string;
  quote: string;
  language: Language;
}

/** One specific gap under a reason, e.g. one missing fact, with how many calls hit it. */
export interface ReasonDetail {
  detail: string;
  count: number;
  /** 0..1 of the reason's calls. */
  share: number;
  /** The newest call with this gap, to read an example. */
  exampleCallId: string;
}

export interface ReasonRow {
  category: FailureCategory;
  handoffType: HandoffType;
  count: number;
  /** 0..1 of analyzed calls in the range. */
  share: number;
  previousCount: number;
  previousShare: number;
  humanMinutes: number;
  topics: Array<{ topic: Topic; count: number }>;
  /** The specific gaps behind this reason, most calls first. */
  details: ReasonDetail[];
  quotes: ReasonQuote[];
}

export interface TrendPoint {
  /** Start of the bucket (hour for 24h, day otherwise), ISO string. */
  bucket: string;
  calls: number;
  containmentRate: number;
}

/** One AI agent profile, compared side by side on the dashboard. */
export interface AgentRow {
  agentId: string;
  agentModel: string | null;
  calls: number;
  containmentRate: number;
  forcedShare: number;
  topCategory: FailureCategory | null;
  /** 0..1 share of that agent's analyzed calls in its top category. */
  topCategoryShare: number;
}

export interface InsightsResponse {
  range: TimeRange;
  /** Agent filter applied to everything except `agents`. Null means all agents. */
  agent: string | null;
  computedAt: string;
  nextSummaryAt: string | null;
  kpis: Kpis;
  previousKpis: Kpis;
  /** Calls the AI did not finish, in the range. */
  failedCalls: number;
  analyzedCalls: number;
  reasons: ReasonRow[];
  trend: TrendPoint[];
  agents: AgentRow[];
  summary: Summary | null;
}

export interface LiveMinute {
  minute: string;
  counts: Record<CallOutcome, number>;
}

export interface StatsResponse {
  windowMinutes: number;
  perMinute: LiveMinute[];
  jobs: JobCounts;
}

export interface CallListItem {
  callId: string;
  pbx: Pbx;
  agentId: string | null;
  startedAt: string;
  outcome: CallOutcome;
  language: Language | null;
  category: FailureCategory | null;
  topic: Topic | null;
  evidenceQuote: string | null;
}

export interface CallDetail {
  call: CallRecord;
  transcript: Transcript | null;
  insight: CallInsight | null;
  job: JobInfo | null;
}

export interface ProviderOption {
  id: string;
  label: string;
  model: string;
  configured: boolean;
}

export interface ProviderSettings {
  active: string;
  options: ProviderOption[];
}

export interface CallsResponse {
  calls: CallListItem[];
}

export interface JobsResponse {
  counts: JobCounts;
  failed: JobInfo[];
}
