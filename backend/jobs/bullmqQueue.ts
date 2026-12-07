import { type Job, type JobType, Queue, UnrecoverableError, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type { JobCounts, JobInfo, JobStatus } from '../../shared/types/job.types.js';
import { DEFAULT_RETRY, type JobData, type JobHandler, type JobQueue, type JobWorker, PermanentJobError, type RetryPolicy, type WorkerOptions } from './types.js';

const STATUS: Partial<Record<string, JobStatus>> = {
  waiting: 'pending',
  'waiting-children': 'pending',
  prioritized: 'pending',
  delayed: 'pending',
  active: 'processing',
  completed: 'done',
  failed: 'failed',
};

/** Failed jobs read, and retried, at a time when retrying all of them. */
const RETRY_PAGE = 100;

/** BullMQ does not allow ":" in custom job ids; call ids look like "freeswitch:<uuid>". */
const jobIdOf = (callId: string) => callId.replaceAll(':', '_');

/**
 * Job queue on Redis with BullMQ. Workers hold a blocking Redis connection
 * and get each job as soon as it is added. If a worker dies mid-job, its lock
 * expires and BullMQ's stalled-job check gives the job to another worker.
 */
export class BullMqQueue implements JobQueue {
  private readonly connection: Redis;
  private readonly queue: Queue<JobData>;
  private readonly workers: Worker<JobData>[] = [];

  constructor(
    private readonly redisUrl: string,
    private readonly policy: RetryPolicy = DEFAULT_RETRY,
    private readonly name = 'call-analysis',
  ) {
    this.connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    this.queue = new Queue<JobData>(name, { connection: this.connection });
  }

  async enqueue(callId: string): Promise<boolean> {
    const jobId = jobIdOf(callId);
    if (await this.queue.getJob(jobId)) return false;
    await this.queue.add('analyze', { callId }, {
      jobId,
      attempts: this.policy.attempts,
      backoff: { type: 'exponential', delay: this.policy.backoffMs },
      removeOnComplete: { age: 7 * 24 * 3600, count: 50_000 },
      removeOnFail: false,
    });
    return true;
  }

  startWorker(handler: JobHandler, options: WorkerOptions): JobWorker {
    const worker = new Worker<JobData>(
      this.name,
      async (job) => {
        try {
          await handler(job.data.callId);
        } catch (error) {
          // Tell BullMQ not to retry errors that retrying cannot fix.
          if (error instanceof PermanentJobError) throw new UnrecoverableError(error.message);
          throw error;
        }
      },
      // Each worker gets its own connection: it blocks while waiting for jobs.
      { connection: new Redis(this.redisUrl, { maxRetriesPerRequest: null }), concurrency: options.concurrency },
    );
    worker.on('failed', (job, error) => {
      if (!job) return;
      const willRetry = error.name !== 'UnrecoverableError' && job.attemptsMade < (job.opts.attempts ?? 1);
      options.onFailed?.(job.data.callId, error, willRetry);
    });
    worker.on('error', (error) => options.onFailed?.('(worker)', error, true));
    this.workers.push(worker);
    return { close: () => worker.close() };
  }

  async get(callId: string): Promise<JobInfo | null> {
    const job = await this.queue.getJob(jobIdOf(callId));
    return job ? toInfo(job, await job.getState()) : null;
  }

  async counts(): Promise<JobCounts> {
    const types: JobType[] = ['waiting', 'prioritized', 'delayed', 'active', 'completed', 'failed'];
    const raw = await this.queue.getJobCounts(...types);
    const counts: JobCounts = { pending: 0, processing: 0, done: 0, failed: 0 };
    for (const [type, count] of Object.entries(raw)) {
      const status = STATUS[type];
      if (status) counts[status] += count;
    }
    return counts;
  }

  async failed(limit = 50): Promise<JobInfo[]> {
    const jobs = await this.queue.getFailed(0, limit - 1);
    return jobs.map((job) => toInfo(job, 'failed'));
  }

  async waiting(limit = 50): Promise<JobInfo[]> {
    // Oldest first: the order workers take them. Each state is read up to `limit`, so cut the joined list.
    const jobs = await this.queue.getJobs(['waiting', 'prioritized', 'delayed'], 0, limit - 1, true);
    return jobs.slice(0, limit).map((job) => toInfo(job, 'waiting'));
  }

  async retry(callId: string): Promise<boolean> {
    const job = await this.queue.getJob(jobIdOf(callId));
    if (!job || (await job.getState()) !== 'failed') return false;
    await job.retry('failed', { resetAttemptsMade: true, resetAttemptsStarted: true });
    return true;
  }

  async retryFailed(): Promise<number> {
    // Read the whole failed list before moving any job: nothing leaves it while it is read, so the pages do not shift.
    const failed: Job<JobData>[] = [];
    for (let start = 0; ; start += RETRY_PAGE) {
      const page = await this.queue.getFailed(start, start + RETRY_PAGE - 1);
      failed.push(...page);
      if (page.length < RETRY_PAGE) break;
    }

    let retried = 0;
    for (let i = 0; i < failed.length; i += RETRY_PAGE) {
      const moved = await Promise.all(
        failed.slice(i, i + RETRY_PAGE).map(async (job) => {
          try {
            await job.retry('failed', { resetAttemptsMade: true, resetAttemptsStarted: true });
            return true;
          } catch {
            // Another request moved the job first: it is in line already.
            return false;
          }
        }),
      );
      retried += moved.filter(Boolean).length;
    }
    return retried;
  }

  async requeue(callId: string): Promise<boolean> {
    const job = await this.queue.getJob(jobIdOf(callId));
    if (!job) return this.enqueue(callId);
    const state = await job.getState();
    if (state !== 'completed' && state !== 'failed') return false;
    try {
      await job.retry(state, { resetAttemptsMade: true, resetAttemptsStarted: true });
    } catch {
      // Another request moved the job first (a double click): it is in line already.
      return false;
    }
    return true;
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    await this.queue.close();
    this.connection.disconnect();
  }

  /** Test helper: removes every job of this queue. */
  async obliterate(): Promise<void> {
    await this.queue.obliterate({ force: true });
  }
}

function toInfo(job: Job<JobData>, state: string): JobInfo {
  return {
    callId: job.data.callId,
    status: STATUS[state] ?? 'pending',
    attempts: job.attemptsMade,
    error: job.failedReason || null,
    updatedAt: new Date(job.finishedOn ?? job.processedOn ?? job.timestamp).toISOString(),
  };
}
