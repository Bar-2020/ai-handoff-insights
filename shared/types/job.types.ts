export type JobStatus = 'pending' | 'processing' | 'done' | 'failed';

/** One "analyze this call" task in the job queue. */
export interface AnalysisJob {
  id: number;
  callId: string;
  status: JobStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lockedBy: string | null;
  lockedUntil: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export type JobCounts = Record<JobStatus, number>;
