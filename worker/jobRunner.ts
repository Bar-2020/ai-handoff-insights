import { analyzeStoredCall } from '../server/analysis/analyzeCall.js';
import type { JobWorker } from '../server/jobs/types.js';
import type { AnalysisWorkerDeps } from './types.js';

/**
 * Receives "analyze this call" jobs as they are queued and runs them.
 * Retries, backoff and the failed state are the queue's job: a thrown error
 * means "try again later", up to the attempt limit.
 */
export function startAnalysisWorker(deps: AnalysisWorkerDeps): JobWorker {
  const log = deps.log ?? (() => {});
  return deps.queue.startWorker(
    async (callId) => {
      const result = await analyzeStoredCall(callId, deps);
      if (result.status === 'saved') log(`${callId}: ${result.insight.category} / ${result.insight.topic} (${result.insight.provider})`);
      else log(`${callId}: skipped, ${result.reason}`);
    },
    {
      concurrency: deps.concurrency,
      onFailed: (callId, error, willRetry) =>
        log(`${callId}: ${error.message}${willRetry ? ', will retry' : ', gave up'}`),
    },
  );
}
