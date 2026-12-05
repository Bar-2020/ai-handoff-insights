import { createApp } from '../../server/app.js';
import { loadConfig } from '../../server/config.js';
import { MemoryStore } from '../../server/store/memoryStore.js';

export const TEST_TOKEN = 'test-token';

export function createTestApp() {
  const config = loadConfig({ INGEST_TOKEN: TEST_TOKEN });
  const store = new MemoryStore();
  const app = createApp({ config, store });
  return { app, store, config };
}
