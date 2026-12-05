import { describe, expect, it } from 'vitest';
import { formatAgo, formatChange, formatCountdown, formatMinutes, formatPercent, formatPoints } from '../../web/src/lib/format';

describe('format', () => {
  it('formats ratios, point changes and relative changes', () => {
    expect(formatPercent(0.234)).toBe('23%');
    expect(formatPoints(0.041)).toBe('+4.1 pts');
    expect(formatPoints(-0.02)).toBe('-2.0 pts');
    expect(formatChange(120, 100)).toBe('+20%');
    expect(formatChange(5, 0)).toBeNull();
  });

  it('formats minutes, times ago and countdowns', () => {
    expect(formatMinutes(95)).toBe('95 min');
    expect(formatMinutes(1200)).toBe('20 h');
    expect(formatAgo(0, 10_000)).toBe('just now');
    expect(formatAgo(0, 180_000)).toBe('3 min ago');
    expect(formatCountdown(65_000, 0)).toBe('1:05');
    expect(formatCountdown(0, 1000)).toBe('now');
  });
});

describe('formatPoints', () => {
  it('never prints a signed zero', () => {
    expect(formatPoints(-0.0002)).toBe('0.0 pts');
  });
});
