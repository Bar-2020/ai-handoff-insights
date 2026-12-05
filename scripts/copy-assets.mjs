// Files tsc does not copy into dist.
import { cpSync } from 'node:fs';

cpSync('server/store/schema.sql', 'dist/server/store/schema.sql');
