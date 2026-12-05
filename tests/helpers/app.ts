import { createApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { Ingest } from '../../server/jobs/enqueue.js';
import { MemoryQueue } from '../../server/jobs/memoryQueue.js';
import { MemoryStore } from '../../server/store/memoryStore.js';

export const TEST_TOKEN = 'test-token';

export function createTestApp() {
  const config = loadConfig({ INGEST_TOKEN: TEST_TOKEN });
  const store = new MemoryStore();
  const queue = new MemoryQueue();
  const ingest = new Ingest(store, queue);
  const app = createApp({ config, store, queue, ingest });
  return { app, store, queue, ingest, config };
}
