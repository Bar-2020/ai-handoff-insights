import type { ProviderSettings } from '../../api/types';

export interface ProviderSwitcherProps {
  settings: ProviderSettings | undefined;
  onChange: (id: string) => void;
  pending: boolean;
  error: string | null;
}
