import { MemoryQueue } from '../../server/jobs/memoryQueue.js';
import { describeQueueContract } from './queueContract.js';

describeQueueContract('MemoryQueue', async (policy) => new MemoryQueue(policy));
