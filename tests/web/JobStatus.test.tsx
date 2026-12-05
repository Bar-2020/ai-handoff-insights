// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JobStatus } from '../../web/src/components/JobStatus/JobStatus';

afterEach(cleanup);

const counts = { pending: 2, processing: 1, done: 40, failed: 1 };
const failed = [{ callId: 'freeswitch:abc', status: 'failed' as const, attempts: 3, error: 'quote not found in transcript', updatedAt: '2026-12-01T10:00:00Z' }];

describe('JobStatus', () => {
  it('lists failed calls with their error and retries one', () => {
    const onRetry = vi.fn();
    render(<JobStatus jobs={{ counts, failed }} onRetry={onRetry} retrying={null} onOpenCall={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /1 call could not be analyzed/ }));
    expect(screen.getByText('quote not found in transcript')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledWith('freeswitch:abc');
  });

  it('says all is well when nothing failed', () => {
    render(<JobStatus jobs={{ counts: { ...counts, failed: 0 }, failed: [] }} onRetry={() => {}} retrying={null} onOpenCall={() => {}} />);
    expect(screen.getByText(/Every call has been analyzed/)).toBeTruthy();
  });
});
