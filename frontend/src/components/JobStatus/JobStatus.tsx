import { useState } from 'react';
import { formatCount, formatDateTime } from '../../lib/format';
import { Card } from '../Card/Card';
import styles from './JobStatus.module.css';
import type { JobStatusProps } from './JobStatus.types.ts';

const STEPS = [
  { key: 'pending', label: 'Waiting' },
  { key: 'processing', label: 'Analyzing' },
  { key: 'done', label: 'Done' },
] as const;

/** The analysis queue. Calls that failed every attempt are listed with their error and a Retry button. */
export function JobStatus({ jobs, onRetry, retrying, onRetryAll, retryingAll, retryAllError = null, onOpenCall, className }: JobStatusProps) {
  const [open, setOpen] = useState(false);
  const failed = jobs?.counts.failed ?? 0;

  return (
    <Card title="Analysis jobs" subtitle="One job per call the AI did not finish" className={className}>
      <dl className={styles.counts}>
        {STEPS.map((step) => (
          <div key={step.key}>
            <dt>{step.label}</dt>
            <dd>{formatCount(jobs?.counts[step.key] ?? 0)}</dd>
          </div>
        ))}
        <div>
          <dt>Failed</dt>
          <dd className={failed ? styles.failed : undefined}>{formatCount(failed)}</dd>
        </div>
      </dl>

      {failed === 0 ? (
        <p className={styles.ok}>
          <span className={styles.okIcon} aria-hidden="true">
            ✓
          </span>
          Every call has been analyzed or is in line.
        </p>
      ) : (
        <>
          <div className={styles.alert}>
            <button type="button" className={styles.warn} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <span className={styles.warnIcon} aria-hidden="true">
                !
              </span>
              {failed === 1 ? '1 call could not be analyzed' : `${formatCount(failed)} calls could not be analyzed`}
            </button>
            <button type="button" className={styles.retryAll} onClick={onRetryAll} disabled={retryingAll}>
              {retryingAll ? 'Queuing...' : failed === 1 ? 'Re-analyze it' : `Re-analyze all ${formatCount(failed)} failed`}
            </button>
          </div>
          {retryAllError && (
            <p role="alert" className={styles.alertError}>
              {retryAllError}
            </p>
          )}
          {open && (
            <ul className={styles.list}>
              {jobs?.failed.map((job) => (
                <li key={job.callId} className={styles.item}>
                  <div className={styles.itemHead}>
                    <button type="button" className={styles.link} onClick={() => onOpenCall(job.callId)}>
                      {job.callId}
                    </button>
                    <span className={styles.meta}>
                      {job.attempts} attempts, {formatDateTime(job.updatedAt)}
                    </span>
                    <button
                      type="button"
                      className={styles.retry}
                      onClick={() => onRetry(job.callId)}
                      disabled={retrying === job.callId}
                    >
                      {retrying === job.callId ? 'Retrying...' : 'Retry'}
                    </button>
                  </div>
                  <p className={styles.error}>{job.error}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
