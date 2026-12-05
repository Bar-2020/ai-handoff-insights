import { randomUUID } from 'node:crypto';
import { describe } from 'vitest';
import { BullMqQueue } from '../../server/jobs/bullmqQueue.js';
import { describeQueueContract } from './queueContract.js';

const redisUrl = process.env.REDIS_URL;

// Runs when a Redis is available, e.g. REDIS_URL=redis://localhost:6379 npm test
describe.skipIf(!redisUrl)('BullMQ queue (needs REDIS_URL)', () => {
  describeQueueContract('BullMqQueue', async (policy) => {
    const queue = new BullMqQueue(redisUrl!, policy, `test-${randomUUID()}`);
    const close = queue.close.bind(queue);
    queue.close = async () => {
      await queue.obliterate();
      await close();
    };
    return queue;
  });
});
