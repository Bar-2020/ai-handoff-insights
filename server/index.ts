import { startAnalysisWorker } from '../worker/jobRunner.js';
import { SummaryScheduler } from './analysis/summaryScheduler.js';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { startAsteriskIngest } from './ingest/asteriskIngest.js';
import { Ingest } from './jobs/enqueue.js';
import { reconcile } from './jobs/reconcile.js';
import { createRuntime, describeRuntime } from './runtime.js';

const RECONCILE_EVERY_MS = 5 * 60_000;

const config = loadConfig();
const runtime = await createRuntime(config);
const { store, queue, registry } = runtime;
const ingest = new Ingest(store, queue);
console.log(`[app] ${describeRuntime(config)}`);

const worker = config.embeddedWorker
  ? startAnalysisWorker({ queue, store, registry, concurrency: config.workerConcurrency, log: (m) => console.log(`[worker] ${m}`) })
  : null;

const scheduler = new SummaryScheduler({
  store,
  registry,
  intervalMs: config.summaryIntervalMs,
  log: (m) => console.log(`[summary] ${m}`),
});
scheduler.start();

const sweep = () =>
  reconcile(store, queue)
    .then((queued) => queued && console.log(`[reconcile] queued ${queued} calls that had no job`))
    .catch((error: Error) => console.error(`[reconcile] ${error.message}`));
const sweepTimer = setInterval(sweep, RECONCILE_EVERY_MS);
void sweep();

const ami = config.ami ? startAsteriskIngest({ ...config.ami, log: console.log }, ingest) : null;

const app = createApp({ config, store, queue, ingest, registry, summaries: scheduler });
const server = app.listen(config.port, () => {
  console.log(`[app] listening on http://localhost:${config.port}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[app] ${signal}, shutting down`);
  server.close();
  scheduler.stop();
  clearInterval(sweepTimer);
  ami?.stop();
  await worker?.close();
  await runtime.close();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
