import type { TimeRange, TrendPoint } from '../../api/types';

export interface ContainmentTrendProps {
  trend: TrendPoint[];
  range: TimeRange;
  stale?: boolean;
  className?: string;
}

/** One point as the chart draws it. */
export interface ChartPoint {
  /** Bucket start (ISO). Unique, unlike the label: a 24h range has 25 hourly buckets, so the first and last share an hour. */
  bucket: string;
  label: string;
  calls: number;
  /** 0..100, null for a bucket with no calls (a gap, not a drop to zero). */
  containment: number | null;
}

export interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

export interface EndDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  value?: number | null;
}
