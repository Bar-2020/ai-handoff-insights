import type { TimeRange } from '../../api/types';
import styles from './Header.module.css';
import type { HeaderProps } from './Header.types.ts';

const RANGES: Array<{ id: TimeRange; label: string }> = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
];

export function Header({ filters, onFiltersChange, agents, children }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <h1 className={styles.title}>AI Handoff Insights</h1>
        <span className={styles.tenant}>NetLine, an internet provider. Simulated data</span>
      </div>
      <div className={styles.bar}>
        <div className={styles.filters}>
          <div role="radiogroup" aria-label="Time range" className={styles.segmented}>
            {RANGES.map((range) => (
              <button
                key={range.id}
                type="button"
                role="radio"
                aria-checked={filters.range === range.id}
                className={styles.segment}
                onClick={() => onFiltersChange({ ...filters, range: range.id })}
              >
                {range.label}
              </button>
            ))}
          </div>
          <label className={styles.field}>
            <span>AI agent</span>
            <select
              value={filters.agent ?? ''}
              onChange={(event) => onFiltersChange({ ...filters, agent: event.target.value || null })}
            >
              <option value="">All agents</option>
              {agents.map((agent) => (
                <option key={agent.agentId} value={agent.agentId}>
                  {agent.agentId}
                  {agent.agentModel ? ` (${agent.agentModel})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={styles.side}>{children}</div>
      </div>
    </header>
  );
}
