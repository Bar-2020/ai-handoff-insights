import { ProviderRegistry, buildProviders } from './analysis/providers/registry.js';
import type { Config } from './config.js';
import { BullMqQueue } from './jobs/bullmqQueue.js';
import { MemoryQueue } from './jobs/memoryQueue.js';
import type { JobQueue } from './jobs/types.js';
import { MemoryStore } from './store/memoryStore.js';
import { PostgresStore } from './store/postgresStore.js';
import type { Store } from './store/types.js';

export interface Runtime {
  store: Store;
  queue: JobQueue;
  registry: ProviderRegistry;
  close(): Promise<void>;
}

/**
 * Picks the backends from the config: Postgres + BullMQ in Docker,
 * memory for `npm run dev`. The rest of the code only sees the interfaces.
 */
export async function createRuntime(config: Config): Promise<Runtime> {
  const store: Store = config.databaseUrl ? new PostgresStore(config.databaseUrl) : new MemoryStore();
  await store.init();
  const queue: JobQueue = config.redisUrl ? new BullMqQueue(config.redisUrl) : new MemoryQueue();
  const registry = new ProviderRegistry(buildProviders(config), store, config.defaultProvider);
  return {
    store,
    queue,
    registry,
    close: async () => {
      await queue.close();
      await store.close();
    },
  };
}

export function describeRuntime(config: Config): string {
  const store = config.databaseUrl ? 'Postgres' : 'memory';
  const queue = config.redisUrl ? 'BullMQ (Redis)' : 'memory queue';
  return `store: ${store}, queue: ${queue}, worker: ${config.embeddedWorker ? 'in this process' : 'separate'}`;
}
