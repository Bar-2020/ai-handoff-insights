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

if (config.ami) startAsteriskIngest({ ...config.ami, log: console.log }, ingest);

const app = createApp({ config, store, queue, ingest });
app.listen(config.port, () => {
  console.log(`app listening on http://localhost:${config.port}`);
});
