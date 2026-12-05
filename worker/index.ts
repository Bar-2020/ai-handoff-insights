import { hostname } from 'node:os';
import { loadConfig } from '../server/config.js';
import { createRuntime } from '../server/runtime.js';
import { startAnalysisWorker } from './jobRunner.js';

/** Standalone worker process. Run as many copies as you like: `docker compose up --scale worker=3`. */
const config = loadConfig({ ...process.env, RUN_WORKER: 'true' });
if (!config.redisUrl) {
  console.error('[worker] REDIS_URL is not set. Without Redis the worker runs inside the app (npm run dev).');
  process.exit(1);
}

const runtime = await createRuntime(config);
const name = `worker-${hostname()}`;
const log = (message: string) => console.log(`[${name}] ${message}`);
const worker = startAnalysisWorker({
  queue: runtime.queue,
  store: runtime.store,
  registry: runtime.registry,
  concurrency: config.workerConcurrency,
  log,
});
log(`waiting for jobs from BullMQ, concurrency ${config.workerConcurrency}`);

async function shutdown(): Promise<void> {
  log('shutting down: finishing jobs in progress');
  await worker.close();
  await runtime.close();
  process.exit(0);
}
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());
