import type { FailureCategory } from '../api/types';

/** Which calls the list in the side drawer shows. `provider` is the analysis model filter; null shows all. */
export interface CallsFilter {
  category: FailureCategory | null;
  provider: string | null;
}

/** What the side drawer shows: a list of calls, or one call. */
export type DrawerState =
  | { kind: 'closed' }
  | ({ kind: 'calls' } & CallsFilter)
  /** `from` is the list the call was opened from, for the Back button. */
  | { kind: 'call'; callId: string; from: CallsFilter | null };
