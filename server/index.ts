import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { MemoryStore } from './store/memoryStore.js';

const config = loadConfig();
const store = new MemoryStore();
await store.init();

const app = createApp({ config, store });
app.listen(config.port, () => {
  console.log(`app listening on http://localhost:${config.port}`);
});
