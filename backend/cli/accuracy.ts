import { parseArgs } from 'node:util';
import { buildProviders } from '../analysis/providers/registry.js';
import { loadConfig } from '../config.js';
import { buildEvalCases, formatReport, runEval, summarize } from './accuracyRunner.js';

/**
 * Measures a provider against the ground-truth labels of the synthetic calls.
 *   npm run test:accuracy -- --provider gemini --count 100
 */
const { values } = parseArgs({
  options: {
    provider: { type: 'string', default: 'mock' },
    count: { type: 'string', default: '200' },
    seed: { type: 'string', default: '7' },
    concurrency: { type: 'string', default: '4' },
    json: { type: 'boolean', default: false },
  },
});

const provider = buildProviders(loadConfig()).find((p) => p.id === values.provider);
if (!provider) {
  console.error(`Unknown provider "${values.provider}". Use mock, gemini or openai.`);
  process.exit(2);
}
if (!provider.isConfigured()) {
  console.error(`Provider "${provider.id}" is not configured. Set its API key (see README).`);
  process.exit(2);
}

const cases = buildEvalCases(Number(values.count), Number(values.seed));
const results = await runEval(cases, provider, {
  concurrency: Number(values.concurrency),
  timeoutMs: 60_000,
  onProgress: (done) => {
    if (process.stderr.isTTY) process.stderr.write(`\r${done}/${cases.length}`);
  },
});
if (process.stderr.isTTY) process.stderr.write('\n');

const report = summarize(results, provider);
console.log(values.json ? JSON.stringify(report, null, 2) : formatReport(report));
