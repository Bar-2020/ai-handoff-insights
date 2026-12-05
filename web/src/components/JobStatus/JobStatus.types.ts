import type { JobsResponse } from '../../api/types';

export interface JobStatusProps {
  jobs: JobsResponse | undefined;
  onRetry: (callId: string) => void;
  /** Call whose retry is in flight. */
  retrying: string | null;
  onOpenCall: (callId: string) => void;
  className?: string;
}
