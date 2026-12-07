import type { JobCounts, JobInfo } from '../../shared/types/job.types.js';
import type { ProviderRegistry } from '../analysis/providers/registry.js';
import type { Store, UpsertResult } from '../store/types.js';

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
  /**
   * Jobs not running yet: waiting for a worker, or for the delay before a retry
   * (those show the attempts used and the last error). Next in line first.
   */
  waiting(limit?: number): Promise<JobInfo[]>;
  /** Puts a failed job back in line with fresh attempts. False if it is not failed. */
  retry(callId: string): Promise<boolean>;
  /** Puts every failed job back in line with fresh attempts, not only the newest ones. Returns how many went back. */
  retryFailed(): Promise<number>;
  /**
   * Queues the call to run again, even if its job already finished or failed.
   * False when the job is already waiting or running: it will run soon anyway.
   */
  requeue(callId: string): Promise<boolean>;
  close(): Promise<void>;
}

export const DEFAULT_RETRY: RetryPolicy = { attempts: 3, backoffMs: 30_000 };

export type MemoryJobState = 'waiting' | 'delayed' | 'active' | 'completed' | 'failed';

export interface MemoryJob {
  callId: string;
  state: MemoryJobState;
  attempts: number;
  error: string | null;
  updatedAt: number;
}

export interface RegisteredWorker {
  handler: JobHandler;
  options: WorkerOptions;
  running: number;
  closed: boolean;
}

export interface IngestResult extends UpsertResult {
  queued: boolean;
}

export interface JobData {
  callId: string;
}

export interface AnalysisWorkerDeps {
  queue: JobQueue;
  store: Store;
  registry: ProviderRegistry;
  /** Calls analyzed at the same time by this worker. */
  concurrency: number;
  /** Max time for one provider call. */
  timeoutMs?: number;
  log?: (message: string) => void;
}
