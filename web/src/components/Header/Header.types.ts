import type { ReactNode } from 'react';
import type { AgentRow, Filters } from '../../api/types';

export interface HeaderProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
  /** Agents seen in the data, for the agent filter. */
  agents: AgentRow[];
  /** Provider switcher and refresh status, on the right. */
  children?: ReactNode;
}
