import type { Summary } from '../../api/types';

export interface TopFixesProps {
  summary: Summary | null;
  now: number;
  onOpenCall: (callId: string) => void;
  stale?: boolean;
  className?: string;
}
