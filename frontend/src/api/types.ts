import type { FailureCategory, TimeRange } from '../../../shared/types/insight.types.ts';

export type {
  AgentRow,
  AnalysisResponse,
  CallDetail,
  CallListItem,
  CallsResponse,
  InsightsResponse,
  JobsResponse,
  Kpis,
  LiveMinute,
  ModelTally,
  ProviderOption,
  ProviderSettings,
  ProviderTally,
  ReanalyzeResponse,
  ReasonRow,
  RetryFailedResponse,
  StatsResponse,
  TrendPoint,
} from '../../../shared/types/api.types.ts';
export type { CallInsight, FailureCategory, Summary, TimeRange, Topic } from '../../../shared/types/insight.types.ts';
export type { JobCounts, JobInfo } from '../../../shared/types/job.types.ts';
export type { CallOutcome, Language, Transcript } from '../../../shared/types/call.types.ts';

/** The filters in the header. They scope every panel. */
export interface Filters {
  range: TimeRange;
  /** Null means all AI agents. */
  agent: string | null;
}

export interface CallsQuery extends Filters {
  category: FailureCategory | null;
  /** Only calls this analysis provider analyzed. Null means any. */
  provider: string | null;
  limit?: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
