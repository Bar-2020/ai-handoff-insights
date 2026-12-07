import { describeQueueContract } from '../testing/queueContract.js';
import { MemoryQueue } from './memoryQueue.js';

describeQueueContract('MemoryQueue', async (policy) => new MemoryQueue(policy));
