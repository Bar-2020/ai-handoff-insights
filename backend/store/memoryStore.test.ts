import { describeStoreContract } from '../testing/storeContract.js';
import { MemoryStore } from './memoryStore.js';

describeStoreContract('MemoryStore', async () => new MemoryStore());
