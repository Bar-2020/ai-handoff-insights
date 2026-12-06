// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReasonRow } from '../../web/src/api/types';
import { ReasonsLeaderboard, changeOf } from '../../web/src/components/ReasonsLeaderboard/ReasonsLeaderboard';

afterEach(cleanup);

const row = (over: Partial<ReasonRow>): ReasonRow => ({
  category: 'missing_knowledge',
  handoffType: 'forced',
  count: 10,
  share: 0.5,
  previousCount: 8,
  previousShare: 0.4,
  humanMinutes: 120,
  topics: [{ topic: 'fiber_prices', count: 9 }],
  details: [],
  quotes: [],
  ...over,
});

const reasons = [
  row({ quotes: [{ callId: 'freeswitch:1', quote: 'כמה עולה סיב של 1000 מגה?', language: 'he' }] }),
  row({ category: 'policy_required', handoffType: 'planned', count: 6, share: 0.3, previousCount: 6, previousShare: 0.3 }),
  row({ category: 'loop_stuck', count: 4, share: 0.2, previousCount: 0, previousShare: 0 }),
];

describe('ReasonsLeaderboard', () => {
  it('ranks reasons with their type, share and change', () => {
    render(<ReasonsLeaderboard reasons={reasons} analyzedCalls={20} expanded={null} onToggle={() => {}} onShowCalls={() => {}} onOpenCall={() => {}} />);
    const rows = screen.getAllByRole('button', { expanded: false });
    expect(within(rows[0]!).getByText('Missing knowledge')).toBeTruthy();
    expect(within(rows[0]!).getByText('Avoidable')).toBeTruthy();
    expect(within(rows[0]!).getByText('+10.0 pts')).toBeTruthy();
    expect(within(rows[1]!).getByText('Planned')).toBeTruthy();
    expect(within(rows[1]!).getByText('no change')).toBeTruthy();
    expect(within(rows[2]!).getByText('new')).toBeTruthy();
  });

  it('shows quotes right to left when expanded and opens the calls', () => {
    const onShowCalls = vi.fn();
    const onOpenCall = vi.fn();
    render(<ReasonsLeaderboard reasons={reasons} analyzedCalls={20} expanded="missing_knowledge" onToggle={() => {}} onShowCalls={onShowCalls} onOpenCall={onOpenCall} />);
    const quote = screen.getByText('כמה עולה סיב של 1000 מגה?');
    expect(quote.getAttribute('dir')).toBe('auto');
    expect(quote.getAttribute('lang')).toBe('he');
    fireEvent.click(screen.getByRole('button', { name: 'Open call' }));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:1');
    fireEvent.click(screen.getByRole('button', { name: 'Show all 10 calls' }));
    expect(onShowCalls).toHaveBeenCalledWith('missing_knowledge');
  });

  it('treats a falling share as good news', () => {
    expect(changeOf(row({ share: 0.3, previousShare: 0.4 }))).toMatchObject({ tone: 'good', arrow: '▼' });
  });
});
