import type { JobCounts, JobInfo } from '../../shared/types/job.types.js';
import { DEFAULT_RETRY, type JobHandler, type JobQueue, type JobWorker, type MemoryJob, type MemoryJobState, PermanentJobError, type RegisteredWorker, type RetryPolicy, type WorkerOptions } from './types.js';

const STATUS: Record<MemoryJobState, JobInfo['status']> = {
  waiting: 'pending',
  delayed: 'pending',
  active: 'processing',
  completed: 'done',
  failed: 'failed',
};

/**
 * In-process queue for tests and `npm run dev`, with the same rules as the
 * BullMQ queue: one job per call, push to free workers, retries with
 * exponential backoff, then "failed" until someone retries it.
 */
export class MemoryQueue implements JobQueue {
  private readonly jobs = new Map<string, MemoryJob>();
  private readonly line: string[] = [];
  private readonly workers: RegisteredWorker[] = [];
  private readonly timers = new Set<NodeJS.Timeout>();

  constructor(private readonly policy: RetryPolicy = DEFAULT_RETRY) {}

  async enqueue(callId: string): Promise<boolean> {
    if (this.jobs.has(callId)) return false;
    this.jobs.set(callId, { callId, state: 'waiting', attempts: 0, error: null, updatedAt: Date.now() });
    this.line.push(callId);
    this.dispatch();
    return true;
  }

  startWorker(handler: JobHandler, options: WorkerOptions): JobWorker {
    const worker: RegisteredWorker = { handler, options, running: 0, closed: false };
    this.workers.push(worker);
    this.dispatch();
    return {
      close: async () => {
        worker.closed = true;
      },
    };
  }

  async get(callId: string): Promise<JobInfo | null> {
    const job = this.jobs.get(callId);
    return job ? info(job) : null;
  }

  async counts(): Promise<JobCounts> {
    const counts: JobCounts = { pending: 0, processing: 0, done: 0, failed: 0 };
    for (const job of this.jobs.values()) counts[STATUS[job.state]] += 1;
    return counts;
  }

  async failed(limit = 50): Promise<JobInfo[]> {
    return [...this.jobs.values()]
      .filter((job) => job.state === 'failed')
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit)
      .map(info);
  }

  async waiting(limit = 50): Promise<JobInfo[]> {
    // Jobs a worker will take next, in line order, then the ones waiting out a retry delay.
    const inLine = this.line.map((callId) => this.jobs.get(callId)).filter((job) => job?.state === 'waiting');
    const delayed = [...this.jobs.values()].filter((job) => job.state === 'delayed').sort((a, b) => a.updatedAt - b.updatedAt);
    return [...inLine, ...delayed].slice(0, limit).map((job) => info(job!));
  }

  async retry(callId: string): Promise<boolean> {
    const job = this.jobs.get(callId);
    if (!job || job.state !== 'failed') return false;
    this.restart(job);
    return true;
  }

  async retryFailed(): Promise<number> {
    const failed = [...this.jobs.values()].filter((job) => job.state === 'failed');
    for (const job of failed) this.restart(job);
    return failed.length;
  }

  async requeue(callId: string): Promise<boolean> {
    const job = this.jobs.get(callId);
    if (!job) return this.enqueue(callId);
    if (job.state !== 'completed' && job.state !== 'failed') return false;
    this.restart(job);
    return true;
  }

  async close(): Promise<void> {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    for (const worker of this.workers) worker.closed = true;
  }

  /** Puts a finished job back in line with fresh attempts. */
  private restart(job: MemoryJob): void {
    Object.assign(job, { state: 'waiting', attempts: 0, error: null, updatedAt: Date.now() });
    this.line.push(job.callId);
    this.dispatch();
  }

  /** Hands waiting jobs to workers with free slots. Runs on every change; there is no timer. */
  private dispatch(): void {
    for (const worker of this.workers) {
      while (!worker.closed && worker.running < worker.options.concurrency && this.line.length > 0) {
        const job = this.jobs.get(this.line.shift()!);
        if (job?.state === 'waiting') void this.run(worker, job);
      }
    }
  }

  private async run(worker: RegisteredWorker, job: MemoryJob): Promise<void> {
    worker.running += 1;
    job.state = 'active';
    job.attempts += 1;
    job.updatedAt = Date.now();
    try {
      await worker.handler(job.callId);
      job.state = 'completed';
      job.error = null;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      const willRetry = !(err instanceof PermanentJobError) && job.attempts < this.policy.attempts;
      job.error = err.message;
      job.state = willRetry ? 'delayed' : 'failed';
      worker.options.onFailed?.(job.callId, err, willRetry);
      if (willRetry) this.later(job, this.policy.backoffMs * 2 ** (job.attempts - 1));
    } finally {
      job.updatedAt = Date.now();
      worker.running -= 1;
      this.dispatch();
    }
  }

  private later(job: MemoryJob, delayMs: number): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      job.state = 'waiting';
      this.line.push(job.callId);
      this.dispatch();
    }, delayMs);
    this.timers.add(timer);
  }
}

function info(job: MemoryJob): JobInfo {
  return {
    callId: job.callId,
    status: STATUS[job.state],
    attempts: job.attempts,
    error: job.error,
    updatedAt: new Date(job.updatedAt).toISOString(),
  };
}
