// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
      { bucket: '2026-12-01T00:00:00.000Z', label: '01 Dec', calls: 120, containment: 25.4 },
      { bucket: '2026-12-02T00:00:00.000Z', label: '02 Dec', calls: 0, containment: null },
      { bucket: '2026-12-03T00:00:00.000Z', label: '03 Dec', calls: 98, containment: 20 },
    ]);
    expect(toChartPoints(trend.slice(0, 1), '24h')[0]?.label).toBe('00:00');
  });

  it('fits the axis to the data and keeps zero', () => {
    expect(axisTicks(toChartPoints(trend, '7d'))).toEqual([0, 10, 20, 30]);
    expect(axisTicks([{ bucket: 'a', label: 'a', calls: 1, containment: 91 }])).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('has a table view with the same numbers', () => {
    render(<ContainmentTrend trend={trend} range="7d" />);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('cell', { name: '25.4%' })).toBeTruthy();
  });

  it('lists all 25 hourly buckets of a 24h range, even the two with the same hour', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const start = Date.parse('2026-12-01T14:00:00.000Z');
    const hourly = Array.from({ length: 25 }, (_, i) => ({ bucket: new Date(start + i * 3_600_000).toISOString(), calls: 10, containmentRate: 0.3 }));
    render(<ContainmentTrend trend={hourly} range="24h" />);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getAllByRole('cell', { name: '14:00' })).toHaveLength(2);
    expect(errors.mock.calls.flat().join(' ')).not.toContain('same key');
    errors.mockRestore();
  });
});
