import type { FailureCategory } from '../api/types';

/** What the side drawer shows: the calls for one reason, or one call. */
export type DrawerState =
  | { kind: 'closed' }
  | { kind: 'calls'; category: FailureCategory | null }
  /** `from` is the list the call was opened from, for the Back button. */
  | { kind: 'call'; callId: string; from: { category: FailureCategory | null } | null };
