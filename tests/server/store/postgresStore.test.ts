import { afterAll, describe } from 'vitest';
import { PostgresStore } from '../../../server/store/postgresStore.js';
import { describeStoreContract } from './storeContract.js';

const databaseUrl = process.env.DATABASE_URL;
const opened: PostgresStore[] = [];

afterAll(async () => {
  await Promise.all(opened.map((store) => store.close()));
});

// Runs when a database is available, e.g. DATABASE_URL=postgres://... npm test
describe.skipIf(!databaseUrl)('Postgres store (needs DATABASE_URL)', () => {
  describeStoreContract('PostgresStore', async () => {
    const store = new PostgresStore(databaseUrl!);
    opened.push(store);
    await store.init();
    await store.truncateAll();
    return store;
  });
});
