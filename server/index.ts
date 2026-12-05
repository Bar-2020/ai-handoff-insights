import { startAnalysisWorker } from '../worker/jobRunner.js';
import { ProviderRegistry, buildProviders } from './analysis/providers/registry.js';
import { SummaryScheduler } from './analysis/summaryScheduler.js';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { startAsteriskIngest } from './ingest/asteriskIngest.js';
import { Ingest } from './jobs/enqueue.js';
import { MemoryQueue } from './jobs/memoryQueue.js';
import { MemoryStore } from './store/memoryStore.js';

const config = loadConfig();
const store = new MemoryStore();
await store.init();
const queue = new MemoryQueue();
const ingest = new Ingest(store, queue);
const registry = new ProviderRegistry(buildProviders(config), store, config.defaultProvider);

// With the in-memory store there is no shared database, so the worker runs inside the app.
startAnalysisWorker({ queue, store, registry, concurrency: 4, log: (m) => console.log(`[worker] ${m}`) });

const scheduler = new SummaryScheduler({
  store,
  registry,
  intervalMs: config.summaryIntervalMs,
  log: (m) => console.log(`[summary] ${m}`),
});
scheduler.start();

if (config.ami) startAsteriskIngest({ ...config.ami, log: console.log }, ingest);

const app = createApp({ config, store, queue, ingest });
app.listen(config.port, () => {
  console.log(`app listening on http://localhost:${config.port}`);
});
