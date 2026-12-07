// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReasonRow } from '../../api/types';
import { ReasonsLeaderboard, changeOf } from './ReasonsLeaderboard';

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

  it('explains that "pts" are percentage points of share', () => {
    render(<ReasonsLeaderboard reasons={reasons} analyzedCalls={20} expanded={null} onToggle={() => {}} onShowCalls={() => {}} onOpenCall={() => {}} />);
    expect(screen.getByText(/in percentage points \(pts\)/)).toBeTruthy();
    expect(screen.getByText('+10.0 pts').getAttribute('title')).toBe('Change in share vs the previous period, in percentage points (pts)');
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

  it('lists the specific gaps under an open reason and opens an example call', () => {
    const onOpenCall = vi.fn();
    const withGaps = [
      row({
        details: [
          { detail: 'Price of the 1 Gbps fiber plan', count: 6, share: 0.6, exampleCallId: 'freeswitch:7' },
          { detail: 'Fiber coverage in Haifa', count: 1, share: 0.1, exampleCallId: 'freeswitch:8' },
        ],
      }),
    ];
    render(<ReasonsLeaderboard reasons={withGaps} analyzedCalls={10} expanded="missing_knowledge" onToggle={() => {}} onShowCalls={() => {}} onOpenCall={onOpenCall} />);
    const list = screen.getByRole('region', { name: 'What the AI did not know' });
    const items = within(list).getAllByRole('listitem');
    expect(within(items[0]!).getByText('Price of the 1 Gbps fiber plan')).toBeTruthy();
    expect(within(items[0]!).getByText('6 calls')).toBeTruthy();
    expect(within(items[1]!).getByText('1 call')).toBeTruthy();
    fireEvent.click(within(items[0]!).getByRole('button', { name: 'Example' }));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:7');
  });

  it('leaves out the quotes heading when a reason has no calls this period', () => {
    const gone = [row({ count: 0, share: 0, previousCount: 5, quotes: [] })];
    render(<ReasonsLeaderboard reasons={gone} analyzedCalls={0} expanded="missing_knowledge" onToggle={() => {}} onShowCalls={() => {}} onOpenCall={() => {}} />);
    expect(screen.queryByText('Example quotes')).toBeNull();
  });

  it('treats a falling share as good news', () => {
    expect(changeOf(row({ share: 0.3, previousShare: 0.4 }))).toMatchObject({ tone: 'good', arrow: '▼' });
  });
});
