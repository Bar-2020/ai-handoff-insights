import type { FailureCategory } from '../api/types';

/** What the side drawer shows: the calls for one reason, or one call. */
export type DrawerState =
  | { kind: 'closed' }
  | { kind: 'calls'; category: FailureCategory | null }
  | { kind: 'call'; callId: string; back: FailureCategory | null | undefined };
