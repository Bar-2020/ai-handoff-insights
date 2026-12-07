import { formatAgo, formatCountdown } from '../../lib/format';
import styles from './RefreshStatus.module.css';
import type { RefreshStatusProps } from './RefreshStatus.types.ts';

/** Says what the two buttons do. They are easy to mix up: one reloads numbers, the other rewrites text. */
export function refreshHelp(intervalMs: number) {
  const minutes = Math.round(intervalMs / 60_000);
  return {
    refresh: `Reload the numbers on this page now. They also reload by themselves every ${minutes === 1 ? 'minute' : `${minutes} minutes`}, as the countdown shows.`,
    summary:
      'Rewrite the "What to fix first" text now, for every time range and AI agent, instead of waiting for the next automatic rewrite. ' +
      'It does not analyze any calls again. The model is asked only when the top reasons or their gaps changed since the last rewrite; otherwise the wording is kept and only the numbers update.',
  };
}

export function RefreshStatus({ updatedAt, intervalMs, fetching, onRefresh, onRunSummary, summaryRunning, now }: RefreshStatusProps) {
  const help = refreshHelp(intervalMs);
  const status = fetching
    ? 'Updating...'
    : updatedAt
      ? `Updated ${formatAgo(updatedAt, now)}, reloads in ${formatCountdown(updatedAt + intervalMs, now)}`
      : 'Loading...';
  return (
    <div className={styles.wrap}>
      <span className={styles.status} aria-live="polite">
        {status}
      </span>
      <button type="button" className={styles.button} onClick={onRefresh} disabled={fetching} title={help.refresh}>
        Refresh
      </button>
      <button type="button" className={styles.button} onClick={onRunSummary} disabled={summaryRunning} title={help.summary}>
        {summaryRunning ? 'Running...' : 'Run summary now'}
      </button>
    </div>
  );
}
