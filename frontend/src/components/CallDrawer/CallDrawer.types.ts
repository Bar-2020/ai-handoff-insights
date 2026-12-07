import type { CallDetail, CallListItem, FailureCategory, ProviderTally } from '../../api/types';

export type CallDrawerView =
  | {
      kind: 'calls';
      category: FailureCategory | null;
      /** Only calls this analysis provider analyzed. Null means any. */
      provider: string | null;
      calls: CallListItem[] | undefined;
      /** Analyzed calls per provider, for the filter menu. */
      providers: ProviderTally[];
      loading: boolean;
    }
  | { kind: 'call'; detail: CallDetail | undefined; loading: boolean; error: string | null; canGoBack: boolean };

export interface CallDrawerProps {
  view: CallDrawerView;
  onClose: () => void;
  onBack: () => void;
  onOpenCall: (callId: string) => void;
  onRetry: (callId: string) => void;
  /** Picks which analysis provider's calls the list shows. Null shows all. */
  onProviderChange: (provider: string | null) => void;
}

/** The list of calls behind a reason. */
export interface CallListProps {
  calls: CallListItem[];
  onOpenCall: (callId: string) => void;
}

/** The "Analyzed by" menu above the call list. */
export interface ProviderFilterProps {
  selected: string | null;
  providers: ProviderTally[];
  onChange: (provider: string | null) => void;
}

/** One call: facts, analysis, transcript and raw record. */
export interface CallViewProps {
  detail: CallDetail;
  onRetry: (callId: string) => void;
}
