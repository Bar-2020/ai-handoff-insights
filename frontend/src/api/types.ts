import type { FailureCategory, TimeRange } from '../../../shared/types/insight.types.ts';

export type {
  AgentRow,
  CallDetail,
  CallListItem,
  CallsResponse,
  InsightsResponse,
  JobsResponse,
  Kpis,
  LiveMinute,
  ProviderOption,
  ProviderSettings,
  ReasonRow,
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
