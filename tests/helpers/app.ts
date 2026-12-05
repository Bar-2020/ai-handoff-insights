import { MockProvider } from '../../server/analysis/providers/mock.js';
import { ProviderRegistry } from '../../server/analysis/providers/registry.js';
import type { InsightProvider } from '../../server/analysis/providers/types.js';
import { SummaryScheduler } from '../../server/analysis/summaryScheduler.js';
import { createApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { Ingest } from '../../server/jobs/enqueue.js';
import { MemoryQueue } from '../../server/jobs/memoryQueue.js';
import { MemoryStore } from '../../server/store/memoryStore.js';
import { startAnalysisWorker } from '../../worker/jobRunner.js';

export const TEST_TOKEN = 'test-token';

export interface TestAppOptions {
  providers?: InsightProvider[];
  /** Start an in-process worker, as `npm run dev` does. */
  worker?: boolean;
  /** Extra environment for loadConfig. */
  env?: Record<string, string>;
}

export function createTestApp(options: TestAppOptions = {}) {
  const config = loadConfig({ INGEST_TOKEN: TEST_TOKEN, WEB_DIR: '/nonexistent', ...options.env });
  const store = new MemoryStore();
  const queue = new MemoryQueue({ attempts: 3, backoffMs: 10 });
  const ingest = new Ingest(store, queue);
  const registry = new ProviderRegistry(options.providers ?? [new MockProvider()], store, 'mock');
  const summaries = new SummaryScheduler({ store, registry, intervalMs: 120_000 });
  if (options.worker) startAnalysisWorker({ queue, store, registry, concurrency: 4 });
  const app = createApp({ config, store, queue, ingest, registry, summaries });
  return { app, store, queue, ingest, registry, summaries, config };
}
