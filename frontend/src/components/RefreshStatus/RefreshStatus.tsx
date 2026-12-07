import { formatAgo, formatCountdown } from '../../lib/format';
import styles from './RefreshStatus.module.css';
import type { RefreshStatusProps } from './RefreshStatus.types.ts';

export function RefreshStatus({ updatedAt, intervalMs, fetching, onRefresh, onRunSummary, summaryRunning, now }: RefreshStatusProps) {
  const status = fetching
    ? 'Updating...'
    : updatedAt
      ? `Updated ${formatAgo(updatedAt, now)}, next in ${formatCountdown(updatedAt + intervalMs, now)}`
      : 'Loading...';
  return (
    <div className={styles.wrap}>
      <span className={styles.status} aria-live="polite">
        {status}
      </span>
      <button type="button" className={styles.button} onClick={onRefresh} disabled={fetching}>
        Refresh
      </button>
      <button type="button" className={styles.button} onClick={onRunSummary} disabled={summaryRunning}>
        {summaryRunning ? 'Running...' : 'Run summary now'}
      </button>
    </div>
  );
}
