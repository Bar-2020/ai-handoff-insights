import type { CallDetail, CallListItem, FailureCategory } from '../../api/types';

export type CallDrawerView =
  | { kind: 'calls'; category: FailureCategory | null; calls: CallListItem[] | undefined; loading: boolean }
  | { kind: 'call'; detail: CallDetail | undefined; loading: boolean; error: string | null; canGoBack: boolean };

export interface CallDrawerProps {
  view: CallDrawerView;
  onClose: () => void;
  onBack: () => void;
  onOpenCall: (callId: string) => void;
  onRetry: (callId: string) => void;
}
