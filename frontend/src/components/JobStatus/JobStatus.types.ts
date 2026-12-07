import type { JobsResponse } from '../../api/types';

export interface JobStatusProps {
  jobs: JobsResponse | undefined;
  onRetry: (callId: string) => void;
  /** Call whose retry is in flight. */
  retrying: string | null;
  /** Puts every failed call back in line, not only the ones listed. */
  onRetryAll: () => void;
  /** The "re-analyze all" request is in flight. */
  retryingAll: boolean;
  retryAllError?: string | null;
  onOpenCall: (callId: string) => void;
  className?: string;
}
