// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KpiTiles, buildTiles } from './KpiTiles';

afterEach(cleanup);

const kpis = { totalCalls: 1000, containmentRate: 0.25, handoffsPer100: 60, humanMinutes: 900, forcedShare: 0.8 };
const previous = { totalCalls: 900, containmentRate: 0.2, handoffsPer100: 50, humanMinutes: 900, forcedShare: 0.8 };

describe('KpiTiles', () => {
  it('marks a rising share handled by the AI alone as good and rising handoffs as bad', () => {
    const tiles = buildTiles({ kpis, previous, range: '7d', failedCalls: 750, analyzedCalls: 740 });
    expect(tiles[0]).toMatchObject({ label: 'Handled by AI alone', value: '25.0%', delta: '+5.0 pts', direction: 'up', upIsGood: true });
    expect(tiles[1]).toMatchObject({ delta: '+20%', direction: 'up', upIsGood: false });
    expect(tiles[2]).toMatchObject({ direction: 'flat' });
    expect(buildTiles({ kpis, previous: { ...previous, forcedShare: 0.8002 }, range: '7d', failedCalls: 1, analyzedCalls: 1 })[3]?.direction).toBe('flat');
    expect(tiles[3]?.note).toBe('740 of 750 failed calls analyzed');
    // The value is agent talk time only, so the note must not promise queue wait as well.
    expect(tiles[2]?.note).toBe('Human agent talk time after the handoff');
  });

  it('says so when there is no earlier period', () => {
    render(<KpiTiles kpis={kpis} previous={{ ...previous, totalCalls: 0 }} range="24h" failedCalls={1} analyzedCalls={1} />);
    expect(screen.getAllByText('No earlier data')).toHaveLength(4);
  });
});
