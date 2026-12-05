import type { JobCounts, JobInfo } from '../../shared/types/job.types.js';

/** Throw this from a handler when retrying cannot help, e.g. the call no longer exists. */
export class PermanentJobError extends Error {
  override readonly name = 'PermanentJobError';
}

export type JobHandler = (callId: string) => Promise<void>;

export interface WorkerOptions {
  /** Jobs this worker runs at the same time. */
  concurrency: number;
  onFailed?: (callId: string, error: Error, willRetry: boolean) => void;
}

export interface JobWorker {
  close(): Promise<void>;
}

export interface RetryPolicy {
  /** Total tries, including the first. */
  attempts: number;
  /** Delay before the first retry; doubles each time. */
  backoffMs: number;
}

/**
 * "Analyze this call" jobs. The job id is the call id, so a call can only
 * have one job. Workers get jobs pushed to them as they are added; nobody polls.
 */
export interface JobQueue {
  /** Returns false when the call already has a job. */
  enqueue(callId: string): Promise<boolean>;
  startWorker(handler: JobHandler, options: WorkerOptions): JobWorker;
  get(callId: string): Promise<JobInfo | null>;
  counts(): Promise<JobCounts>;
  /** Jobs that used all their attempts, newest first. */
  failed(limit?: number): Promise<JobInfo[]>;
  /** Puts a failed job back in line with fresh attempts. False if it is not failed. */
  retry(callId: string): Promise<boolean>;
  close(): Promise<void>;
}

export const DEFAULT_RETRY: RetryPolicy = { attempts: 3, backoffMs: 30_000 };
