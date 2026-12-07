import type { ReactNode } from 'react';
import type { AgentRow, Filters } from '../../api/types';

export interface HeaderProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  /** Agents seen in the data, for the agent filter. */
  agents: AgentRow[];
  /** Opens the list of every call in the filters, with the model that analyzed each. */
  onShowCalls: () => void;
  /** Provider switcher and refresh status, on the right. */
  children?: ReactNode;
}
