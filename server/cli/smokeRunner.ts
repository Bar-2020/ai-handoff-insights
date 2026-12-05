import type { InsightsResponse, JobsResponse, StatsResponse } from '../../shared/types/api.types.js';
import type { SmokeCheck } from './types.js';

export interface SmokeOptions {
  baseUrl: string;
  /** How long to wait for every check to pass. */
  timeoutMs: number;
  intervalMs: number;
  fetchFn?: typeof fetch;
}

async function getJson<T>(fetchFn: typeof fetch, url: string): Promise<T> {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return (await res.json()) as T;
}

const check = (name: string, ok: boolean, detail: string): SmokeCheck => ({ name, ok, detail });

/** One pass over the running stack. */
export async function smokeOnce(baseUrl: string, fetchFn: typeof fetch = fetch): Promise<SmokeCheck[]> {
  const url = (path: string) => new URL(path, baseUrl).toString();
  try {
    const health = await getJson<{ status: string }>(fetchFn, url('/api/health'));
    const [stats, jobs, insights] = await Promise.all([
      getJson<StatsResponse>(fetchFn, url('/api/stats')),
      getJson<JobsResponse>(fetchFn, url('/api/jobs')),
      getJson<InsightsResponse>(fetchFn, url('/api/insights?range=7d')),
    ]);
    return [
      check('app is up', health.status === 'ok', `health: ${health.status}`),
      check('FreeSWITCH calls arrive', stats.byPbx.freeswitch > 0, `${stats.byPbx.freeswitch} in the last 30 min`),
      check('Asterisk calls arrive', stats.byPbx.asterisk > 0, `${stats.byPbx.asterisk} in the last 30 min`),
      check('workers analyze calls', jobs.counts.done > 0, `${jobs.counts.done} done, ${jobs.counts.pending} pending`),
      check('no failed analysis jobs', jobs.counts.failed === 0, `${jobs.counts.failed} failed`),
      check('reasons are ranked', insights.reasons.length > 0, `${insights.reasons.length} reasons, ${insights.analyzedCalls} calls`),
      check('fixes summary is written', insights.summary !== null, insights.summary ? `by ${insights.summary.source}` : 'none yet'),
    ];
  } catch (error) {
    return [check('app is up', false, error instanceof Error ? error.message : String(error))];
  }
}

/** Repeats the checks until all pass or time runs out. Returns the last pass. */
export async function runSmoke({ baseUrl, timeoutMs, intervalMs, fetchFn = fetch }: SmokeOptions): Promise<SmokeCheck[]> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const checks = await smokeOnce(baseUrl, fetchFn);
    if (checks.every((c) => c.ok) || Date.now() + intervalMs > deadline) return checks;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export function formatChecks(checks: SmokeCheck[]): string {
  return checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'}  ${c.name.padEnd(26)} ${c.detail}`).join('\n');
}
