import type { FailureCategory, ReasonRow } from '../../api/types';

export interface ShareBarProps {
  reasons: ReasonRow[];
  stale?: boolean;
  className?: string;
}

export interface Segment {
  key: FailureCategory | 'fold';
  label: string;
  count: number;
  /** 0..1 of all analyzed calls. */
  share: number;
  color: string;
}
