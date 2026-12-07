import type { TimeRange } from '../../api/types';
import { RANGE_LABELS } from '../../lib/labels';
import styles from './Header.module.css';
import type { HeaderProps } from './Header.types.ts';

const RANGES: TimeRange[] = ['24h', '7d', '30d'];

export function Header({ filters, onFiltersChange, agents, onShowCalls, children }: HeaderProps) {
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
                key={range}
                type="button"
                role="radio"
                aria-checked={filters.range === range}
                className={styles.segment}
                onClick={() => onFiltersChange({ ...filters, range })}
              >
                {RANGE_LABELS[range]}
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
          <button type="button" className={styles.calls} onClick={onShowCalls}>
            All calls
          </button>
        </div>
        <div className={styles.side}>{children}</div>
      </div>
    </header>
  );
}
