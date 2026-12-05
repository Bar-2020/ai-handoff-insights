export type JobStatus = 'pending' | 'processing' | 'done' | 'failed';

/** The analysis job of one call, as the dashboard sees it. */
export interface JobInfo {
  callId: string;
  status: JobStatus;
  attempts: number;
  error: string | null;
  updatedAt: string;
}

export type JobCounts = Record<JobStatus, number>;
