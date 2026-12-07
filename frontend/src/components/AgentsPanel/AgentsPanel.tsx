import { CATEGORY_LABELS } from '../../../../shared/taxonomy';
import { formatCount, formatPercent } from '../../lib/format';
import { CATEGORY_COLOR, PRIMARY_COLOR } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './AgentsPanel.module.css';
import type { AgentsPanelProps } from './AgentsPanel.types.ts';

/**
 * One row per AI agent profile (e.g. a small model for home customers and a
 * larger one for business customers), so their weak spots can be compared.
 * Picking a row filters the whole dashboard to that agent.
 */
export function AgentsPanel({ agents, selected, onSelect, stale, className }: AgentsPanelProps) {
  return (
    <Card
      title="AI agents compared"
      subtitle="Share of calls each agent handled alone, and where each one fails most. Pick one to filter the dashboard."
      className={className}
      stale={stale}
      table={() => (
        <table>
          <thead>
            <tr>
              <th>Agent</th>
              <th>Model</th>
              <th className="num">Calls</th>
              <th className="num">Handled alone</th>
              <th className="num">Avoidable</th>
              <th>Top reason</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.agentId}>
                <td>{a.agentId}</td>
                <td>{a.agentModel ?? ''}</td>
                <td className="num">{a.calls}</td>
                <td className="num">{formatPercent(a.containmentRate, 1)}</td>
                <td className="num">{formatPercent(a.forcedShare)}</td>
                <td>{a.topCategory ? `${CATEGORY_LABELS[a.topCategory]} (${formatPercent(a.topCategoryShare)})` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    >
      {agents.length === 0 ? (
        <p className={styles.empty}>No calls in this range yet.</p>
      ) : (
        <ul className={styles.list}>
          {agents.map((agent) => {
            const active = selected === agent.agentId;
            return (
              <li key={agent.agentId}>
                <button
                  type="button"
                  className={styles.row}
                  aria-pressed={active}
                  onClick={() => onSelect(active ? null : agent.agentId)}
                >
                  <span className={styles.name}>
                    <strong>{agent.agentId}</strong>
                    <span className={styles.model}>{agent.agentModel ?? 'unknown model'}</span>
                  </span>
                  <span className={styles.meterRow}>
                    <span
                      className={styles.meter}
                      role="meter"
                      aria-label={`${agent.agentId} handled by AI alone`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(agent.containmentRate * 100)}
                    >
                      <span className={styles.fill} style={{ width: `${agent.containmentRate * 100}%`, background: PRIMARY_COLOR }} />
                    </span>
                    <span className={styles.figure}>{formatPercent(agent.containmentRate, 1)}</span>
                  </span>
                  <span className={styles.facts}>
                    {formatCount(agent.calls)} calls, {formatPercent(agent.forcedShare)} of handoffs avoidable
                  </span>
                  {agent.topCategory && (
                    <span className={styles.top}>
                      <span className={styles.swatch} style={{ background: CATEGORY_COLOR[agent.topCategory] }} aria-hidden="true" />
                      Fails most on {CATEGORY_LABELS[agent.topCategory].toLowerCase()} ({formatPercent(agent.topCategoryShare)})
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
