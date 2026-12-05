import { useState } from 'react';
import { CALL_OUTCOMES } from '../../../../shared/taxonomy';
import type { CallOutcome, LiveMinute } from '../../api/types';
import { formatCount } from '../../lib/format';
import { PRIMARY_COLOR } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './LiveIngest.module.css';
import type { LiveIngestProps } from './LiveIngest.types';

const OUTCOME_LABELS: Record<CallOutcome, string> = {
  resolved: 'AI finished',
  handoff_answered: 'Handoff, answered',
  handoff_abandoned: 'Handoff, caller left the queue',
  abandoned_ai: 'Hung up on the AI',
};

const total = (minute: LiveMinute) => CALL_OUTCOMES.reduce((sum, outcome) => sum + minute.counts[outcome], 0);
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function LiveIngest({ stats, className }: LiveIngestProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const minutes = stats?.perMinute ?? [];
  const totals = minutes.map(total);
  const max = Math.max(1, ...totals);
  const sum = totals.reduce((a, b) => a + b, 0);
  const resolved = minutes.reduce((a, m) => a + m.counts.resolved, 0);
  const focus = hovered === null ? null : minutes[hovered];

  return (
    <Card
      title="Live call records"
      subtitle="Calls that ended in the last 30 minutes, per minute"
      className={className}
      table={() => (
        <table>
          <thead>
            <tr>
              <th>Minute</th>
              <th className="num">Calls</th>
              {CALL_OUTCOMES.map((o) => (
                <th key={o} className="num">
                  {OUTCOME_LABELS[o]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {minutes.map((m) => (
              <tr key={m.minute}>
                <td>{clock(m.minute)}</td>
                <td className="num">{total(m)}</td>
                {CALL_OUTCOMES.map((o) => (
                  <td key={o} className="num">
                    {m.counts[o]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    >
      <dl className={styles.numbers}>
        <div>
          <dt>Calls</dt>
          <dd>{formatCount(sum)}</dd>
        </div>
        <div>
          <dt>FreeSWITCH</dt>
          <dd>{formatCount(stats?.byPbx.freeswitch ?? 0)}</dd>
        </div>
        <div>
          <dt>Asterisk</dt>
          <dd>{formatCount(stats?.byPbx.asterisk ?? 0)}</dd>
        </div>
        <div>
          <dt>AI finished</dt>
          <dd>{formatCount(resolved)}</dd>
        </div>
      </dl>
      <div className={styles.chart} onMouseLeave={() => setHovered(null)}>
        <span className={styles.max}>{max}/min</span>
        <div className={styles.plot} role="img" aria-label={`Calls per minute, ${sum} in the last 30 minutes`}>
          {totals.map((value, index) => (
            <div
              key={minutes[index]!.minute}
              className={styles.slot}
              onMouseEnter={() => setHovered(index)}
              data-active={hovered === index || undefined}
            >
              {value > 0 && <div className={styles.bar} style={{ height: `${(value / max) * 100}%`, background: PRIMARY_COLOR }} />}
            </div>
          ))}
        </div>
        <div className={styles.axis}>
          <span>{minutes[0] ? clock(minutes[0].minute) : ''}</span>
          <span>now</span>
        </div>
        {focus && (
          <div className={styles.tooltip} style={{ left: `${((hovered! + 0.5) / minutes.length) * 100}%` }}>
            <strong>{total(focus)} calls</strong> at {clock(focus.minute)}
            {CALL_OUTCOMES.filter((o) => focus.counts[o] > 0).map((o) => (
              <div key={o}>
                <strong>{focus.counts[o]}</strong> {OUTCOME_LABELS[o]}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
