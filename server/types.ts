import type { Config } from './config.js';
import type { Ingest } from './jobs/enqueue.js';
import type { JobQueue } from './jobs/types.js';
import type { Store } from './store/types.js';

/** Everything the HTTP app needs, passed in so tests can swap parts. */
export interface AppDeps {
  config: Config;
  store: Store;
  queue: JobQueue;
  ingest: Ingest;
}
