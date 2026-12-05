import type { TimeRange, TrendPoint } from '../../api/types';

export interface ContainmentTrendProps {
  trend: TrendPoint[];
  range: TimeRange;
  stale?: boolean;
  className?: string;
}

/** One point as the chart draws it. */
export interface ChartPoint {
  label: string;
  calls: number;
  /** 0..100, null for a bucket with no calls (a gap, not a drop to zero). */
  containment: number | null;
}
