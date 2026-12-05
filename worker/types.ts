import type { ProviderRegistry } from '../server/analysis/providers/registry.js';
import type { JobQueue } from '../server/jobs/types.js';
import type { Store } from '../server/store/types.js';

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
