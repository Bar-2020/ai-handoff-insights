// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RefreshStatus, refreshHelp } from './RefreshStatus';

afterEach(cleanup);

const show = () =>
  render(<RefreshStatus updatedAt={0} intervalMs={120_000} fetching={false} onRefresh={() => {}} onRunSummary={() => {}} summaryRunning={false} now={0} />);

describe('RefreshStatus', () => {
  it('explains each button in a tooltip, so reloading numbers is not mixed up with rewriting the text', () => {
    show();
    expect(screen.getByRole('button', { name: 'Refresh' }).getAttribute('title')).toContain('Reload the numbers on this page now');
    const summary = screen.getByRole('button', { name: 'Run summary now' }).getAttribute('title')!;
    expect(summary).toContain('Rewrite the "What to fix first" text now');
    expect(summary).toContain('every time range and AI agent');
    expect(summary).toContain('does not analyze any calls again');
  });

  it('names the reload interval in the Refresh tooltip', () => {
    expect(refreshHelp(120_000).refresh).toContain('every 2 minutes');
    expect(refreshHelp(60_000).refresh).toContain('every minute');
  });
});
