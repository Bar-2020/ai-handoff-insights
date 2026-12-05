import { MemoryStore } from '../../../server/store/memoryStore.js';
import { describeStoreContract } from './storeContract.js';

describeStoreContract('MemoryStore', async () => new MemoryStore());
