import type { Kpis, TimeRange } from '../../api/types';

export interface KpiTilesProps {
  kpis: Kpis;
  previous: Kpis;
  range: TimeRange;
  /** Calls the AI did not finish, and how many of them have been analyzed. */
  failedCalls: number;
  analyzedCalls: number;
}

export interface TileSpec {
  label: string;
  value: string;
  /** Signed change text, or null when there is no earlier data. */
  delta: string | null;
  /** Direction of the change. */
  direction: 'up' | 'down' | 'flat';
  /** Whether a rising value is good news. */
  upIsGood: boolean;
  note: string;
}
