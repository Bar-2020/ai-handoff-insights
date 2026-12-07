// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JobStatusProps } from './JobStatus.types.ts';
import { JobStatus } from './JobStatus';

afterEach(cleanup);

const counts = { pending: 2, processing: 1, done: 40, failed: 1 };
const failed = [{ callId: 'freeswitch:abc', status: 'failed' as const, attempts: 3, error: 'quote not found in transcript', updatedAt: '2026-12-01T10:00:00Z' }];
const waiting = [
  { callId: 'freeswitch:first', status: 'pending' as const, attempts: 0, error: null, updatedAt: '2026-12-01T10:01:00Z' },
  { callId: 'freeswitch:second', status: 'pending' as const, attempts: 1, error: 'provider timeout', updatedAt: '2026-12-01T10:02:00Z' },
];

const show = (props: Partial<JobStatusProps> = {}) =>
  render(
    <JobStatus
      jobs={{ counts, failed, waiting }}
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

  it('lists the waiting calls in line order, with the retries and errors, and opens one', () => {
    const onOpenCall = vi.fn();
    show({ onOpenCall });
    expect(screen.queryByRole('list', { name: /Waiting calls/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2 calls are waiting to be analyzed' }));
    const items = within(screen.getByRole('list', { name: 'Waiting calls, next in line first' })).getAllByRole('listitem');
    expect(items.map((item) => within(item).getByRole('button').textContent)).toEqual(['freeswitch:first', 'freeswitch:second']);
    expect(items[0]!.textContent).toContain('queued');
    expect(items[1]!.textContent).toContain('retrying, 1 attempt so far');
    expect(items[1]!.textContent).toContain('provider timeout');
    fireEvent.click(within(items[0]!).getByRole('button', { name: 'freeswitch:first' }));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:first');
  });

  it('says how many more are in line than the list shows', () => {
    show({ jobs: { counts: { ...counts, pending: 1200 }, failed, waiting } });
    fireEvent.click(screen.getByRole('button', { name: '1,200 calls are waiting to be analyzed' }));
    expect(screen.getByText('Showing the next 2 of 1,200.')).toBeTruthy();
  });

  it('has no waiting list when nothing waits', () => {
    show({ jobs: { counts: { ...counts, pending: 0 }, failed, waiting: [] } });
    expect(screen.queryByRole('button', { name: /waiting to be analyzed/ })).toBeNull();
  });

  it('says all is well when nothing failed', () => {
    show({ jobs: { counts: { ...counts, failed: 0 }, failed: [], waiting } });
    expect(screen.getByText(/Every call has been analyzed/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Re-analyze/ })).toBeNull();
  });

  it('re-analyzes every failed call with one click, even when the list is closed', () => {
    const onRetryAll = vi.fn();
    // 120 failed, but the dashboard only lists the newest ones: the count comes from the totals.
    show({ jobs: { counts: { ...counts, failed: 120 }, failed, waiting }, onRetryAll });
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
