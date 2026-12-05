// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ContainmentTrend, axisTicks, toChartPoints } from '../../web/src/components/ContainmentTrend/ContainmentTrend';

afterEach(cleanup);

const trend = [
  { bucket: '2026-12-01T00:00:00.000Z', calls: 120, containmentRate: 0.254 },
  { bucket: '2026-12-02T00:00:00.000Z', calls: 0, containmentRate: 0 },
  { bucket: '2026-12-03T00:00:00.000Z', calls: 98, containmentRate: 0.2 },
];

describe('ContainmentTrend', () => {
  it('turns buckets into percent points and leaves a gap for empty ones', () => {
    expect(toChartPoints(trend, '7d')).toEqual([
      { label: '01 Dec', calls: 120, containment: 25.4 },
      { label: '02 Dec', calls: 0, containment: null },
      { label: '03 Dec', calls: 98, containment: 20 },
    ]);
    expect(toChartPoints(trend.slice(0, 1), '24h')[0]?.label).toBe('00:00');
  });

  it('fits the axis to the data and keeps zero', () => {
    expect(axisTicks(toChartPoints(trend, '7d'))).toEqual([0, 10, 20, 30]);
    expect(axisTicks([{ label: 'a', calls: 1, containment: 91 }])).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('has a table view with the same numbers', () => {
    render(<ContainmentTrend trend={trend} range="7d" />);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('cell', { name: '25.4%' })).toBeTruthy();
  });
});
