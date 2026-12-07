import type { FailureCategory, ReasonRow } from '../../api/types';

export interface ReasonsLeaderboardProps {
  reasons: ReasonRow[];
  analyzedCalls: number;
  /** The expanded row. */
  expanded: FailureCategory | null;
  onToggle: (category: FailureCategory) => void;
  onShowCalls: (category: FailureCategory) => void;
  onOpenCall: (callId: string) => void;
  stale?: boolean;
  className?: string;
}

export interface ChangeBadge {
  text: string;
  /** More handoffs for a reason is bad news. */
  tone: 'good' | 'bad' | 'neutral';
  arrow: '▲' | '▼' | '';
}
