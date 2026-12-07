// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StatsResponse } from '../../api/types';
import { LiveIngest } from './LiveIngest';

afterEach(cleanup);

const minute = (iso: string, resolved: number, handoff: number) => ({
  minute: iso,
  counts: { resolved, handoff_answered: handoff, handoff_abandoned: 0, abandoned_ai: 0 },
});

const stats: StatsResponse = {
  windowMinutes: 30,
  perMinute: [minute('2026-12-07T10:00:00Z', 1, 2), minute('2026-12-07T10:01:00Z', 0, 0), minute('2026-12-07T10:02:00Z', 3, 0)],
  jobs: { pending: 0, processing: 0, done: 0, failed: 0 },
};

describe('LiveIngest', () => {
  it('shows the calls of the last 30 minutes as a chart, with no table to switch to', () => {
    render(<LiveIngest stats={stats} />);
    expect(screen.getByRole('img', { name: 'Calls per minute, 6 in the last 30 minutes' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Table' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
