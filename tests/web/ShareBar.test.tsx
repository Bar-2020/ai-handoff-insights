// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FAILURE_CATEGORIES } from '../../shared/taxonomy';
import type { ReasonRow } from '../../web/src/api/types';
import { ShareBar, toSegments } from '../../web/src/components/ShareBar/ShareBar';

afterEach(cleanup);

const reasons: ReasonRow[] = FAILURE_CATEGORIES.map((category, index) => ({
  category,
  handoffType: 'forced',
  count: 80 - index * 10,
  share: 0,
  previousCount: 0,
  previousShare: 0,
  humanMinutes: 0,
  topics: [],
  details: [],
  quotes: [],
}));

describe('ShareBar', () => {
  it('keeps the top five and folds the rest into one block', () => {
    const segments = toSegments(reasons);
    expect(segments.map((s) => s.key)).toEqual([...FAILURE_CATEGORIES.slice(0, 5), 'fold']);
    expect(segments.at(-1)).toMatchObject({ count: 30 + 20 + 10, label: 'All other reasons' });
    expect(segments.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1);
  });

  it('keeps each reason in its own color whatever its rank', () => {
    const swapped = reasons.map((r) => (r.category === 'misunderstanding' ? { ...r, count: 500 } : r));
    const color = (list: ReasonRow[]) => toSegments(list).find((s) => s.key === 'misunderstanding')?.color;
    expect(color(swapped)).toBe(color(reasons));
  });

  it('names every block for screen readers and prints the share on wide ones', () => {
    render(<ShareBar reasons={reasons} />);
    expect(screen.getByRole('listitem', { name: 'Missing knowledge: 80 calls, 22%' }).textContent).toBe('22%');
    expect(screen.getByText('All other reasons')).toBeTruthy();
  });
});
