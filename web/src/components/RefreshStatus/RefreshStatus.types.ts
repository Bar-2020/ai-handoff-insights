export interface RefreshStatusProps {
  /** When the data on screen was fetched (ms). 0 before the first load. */
  updatedAt: number;
  /** Polling interval (ms). */
  intervalMs: number;
  fetching: boolean;
  onRefresh: () => void;
  /** Rewrites the fixes summary now instead of waiting for the schedule. */
  onRunSummary: () => void;
  summaryRunning: boolean;
  now: number;
}
