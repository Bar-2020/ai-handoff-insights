// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JobStatusProps } from './JobStatus.types.ts';
import { JobStatus } from './JobStatus';

afterEach(cleanup);

const counts = { pending: 2, processing: 1, done: 40, failed: 1 };
const failed = [{ callId: 'freeswitch:abc', status: 'failed' as const, attempts: 3, error: 'quote not found in transcript', updatedAt: '2026-12-01T10:00:00Z' }];

const show = (props: Partial<JobStatusProps> = {}) =>
  render(
    <JobStatus
      jobs={{ counts, failed }}
      onRetry={() => {}}
      retrying={null}
      onRetryAll={() => {}}
      retryingAll={false}
      onOpenCall={() => {}}
      {...props}
    />,
  );

describe('JobStatus', () => {
  it('lists failed calls with their error and retries one', () => {
    const onRetry = vi.fn();
    show({ onRetry });
    fireEvent.click(screen.getByRole('button', { name: /1 call could not be analyzed/ }));
    expect(screen.getByText('quote not found in transcript')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledWith('freeswitch:abc');
  });

  it('says all is well when nothing failed', () => {
    show({ jobs: { counts: { ...counts, failed: 0 }, failed: [] } });
    expect(screen.getByText(/Every call has been analyzed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Re-analyze/ })).toBeNull();
  });

  it('re-analyzes every failed call with one click, even when the list is closed', () => {
    const onRetryAll = vi.fn();
    // 120 failed, but the dashboard only lists the newest ones: the count comes from the totals.
    show({ jobs: { counts: { ...counts, failed: 120 }, failed }, onRetryAll });
    fireEvent.click(screen.getByRole('button', { name: 'Re-analyze all 120 failed' }));
    expect(onRetryAll).toHaveBeenCalledOnce();
  });

  it('words the button for a single failed call', () => {
    show();
    expect(screen.getByRole('button', { name: 'Re-analyze it' })).toBeTruthy();
  });

  it('cannot be clicked twice while queuing, and shows an error', () => {
    const onRetryAll = vi.fn();
    show({ retryingAll: true, retryAllError: '500 Internal Server Error', onRetryAll });
    const button = screen.getByRole('button', { name: 'Queuing...' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onRetryAll).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('500 Internal Server Error');
  });
});
