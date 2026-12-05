import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { startAsteriskIngest } from './ingest/asteriskIngest.js';
import { MemoryStore } from './store/memoryStore.js';

const config = loadConfig();
const store = new MemoryStore();
await store.init();

if (config.ami) startAsteriskIngest({ ...config.ami, log: console.log }, store);

const app = createApp({ config, store });
app.listen(config.port, () => {
  console.log(`app listening on http://localhost:${config.port}`);
});
