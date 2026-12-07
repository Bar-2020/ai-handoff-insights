import { parseArgs } from 'node:util';
import { formatChecks, runSmoke } from './smokeRunner.js';

/**
 * Checks a running stack end to end: FreeSWITCH sends calls, workers analyze
 * them and the dashboard API returns ranked reasons.
 *   npm run smoke -- --url http://localhost:3000 --timeout 180
 */
const { values } = parseArgs({
  options: {
    url: { type: 'string', default: process.env.SMOKE_URL ?? 'http://localhost:3000' },
    timeout: { type: 'string', default: '180' },
  },
});

console.log(`Checking ${values.url} (waits up to ${values.timeout} s)`);
const checks = await runSmoke({ baseUrl: values.url, timeoutMs: Number(values.timeout) * 1000, intervalMs: 5000 });
console.log(formatChecks(checks));
process.exit(checks.every((c) => c.ok) ? 0 : 1);
