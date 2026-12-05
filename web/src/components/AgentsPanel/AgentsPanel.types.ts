import type { AgentRow } from '../../api/types';

export interface AgentsPanelProps {
  agents: AgentRow[];
  /** The agent filter in the header. */
  selected: string | null;
  onSelect: (agentId: string | null) => void;
  stale?: boolean;
  className?: string;
}
