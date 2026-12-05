import { CATEGORY_DESCRIPTIONS, CATEGORY_LABELS, TOPIC_LABELS } from '../../../../shared/taxonomy';
import type { ReasonRow } from '../../api/types';
import { formatCount, formatMinutes, formatPercent, formatPoints } from '../../lib/format';
import { CATEGORY_COLOR } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './ReasonsLeaderboard.module.css';
import type { ChangeBadge, ReasonsLeaderboardProps } from './ReasonsLeaderboard.types';

/** Share change against the previous period. Under half a point counts as no change. */
export function changeOf(row: ReasonRow): ChangeBadge {
  if (row.previousCount === 0) return row.count > 0 ? { text: 'new', tone: 'bad', arrow: '' } : { text: '', tone: 'neutral', arrow: '' };
  const delta = row.share - row.previousShare;
  if (Math.abs(delta) < 0.005) return { text: 'no change', tone: 'neutral', arrow: '' };
  return { text: formatPoints(delta), tone: delta > 0 ? 'bad' : 'good', arrow: delta > 0 ? '▲' : '▼' };
}

export function ReasonsLeaderboard({
  reasons,
  analyzedCalls,
  expanded,
  onToggle,
  onShowCalls,
  onOpenCall,
  stale,
  className,
}: ReasonsLeaderboardProps) {
  const maxShare = Math.max(0.0001, ...reasons.map((r) => r.share));

  return (
    <Card
      title="Why calls reach a human"
      subtitle={`${formatCount(analyzedCalls)} analyzed calls, ranked by count. Change is in share vs the previous period.`}
      className={className}
      stale={stale}
      table={() => (
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Reason</th>
              <th>Type</th>
              <th className="num">Calls</th>
              <th className="num">Share</th>
              <th className="num">Change</th>
              <th className="num">Human time</th>
            </tr>
          </thead>
          <tbody>
            {reasons.map((row, index) => (
              <tr key={row.category}>
                <td>{index + 1}</td>
                <td>{CATEGORY_LABELS[row.category]}</td>
                <td>{row.handoffType === 'planned' ? 'Planned' : 'Avoidable'}</td>
                <td className="num">{row.count}</td>
                <td className="num">{formatPercent(row.share, 1)}</td>
                <td className="num">{changeOf(row).text}</td>
                <td className="num">{formatMinutes(row.humanMinutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    >
      {reasons.length === 0 ? (
        <p className={styles.empty}>No analyzed calls in this range yet.</p>
      ) : (
        <ol className={styles.list}>
          {reasons.map((row, index) => {
            const change = changeOf(row);
            const open = expanded === row.category;
            return (
              <li key={row.category} className={styles.item}>
                <button
                  type="button"
                  className={styles.row}
                  aria-expanded={open}
                  onClick={() => onToggle(row.category)}
                >
                  <span className={styles.rank}>{index + 1}</span>
                  <span className={styles.name}>
                    <span className={styles.swatch} style={{ background: CATEGORY_COLOR[row.category] }} aria-hidden="true" />
                    {CATEGORY_LABELS[row.category]}
                    <span className={row.handoffType === 'planned' ? styles.planned : styles.avoidable}>
                      {row.handoffType === 'planned' ? 'Planned' : 'Avoidable'}
                    </span>
                  </span>
                  <span className={styles.track}>
                    <span
                      className={styles.bar}
                      style={{ width: `${(row.share / maxShare) * 100}%`, background: CATEGORY_COLOR[row.category] }}
                    />
                    <span className={styles.value}>{formatPercent(row.share)}</span>
                  </span>
                  <span className={styles.count}>{formatCount(row.count)}</span>
                  <span className={`${styles.change} ${styles[change.tone]}`}>
                    {change.arrow && <span aria-hidden="true">{change.arrow} </span>}
                    {change.text}
                  </span>
                </button>
                {open && (
                  <div className={styles.details}>
                    <p className={styles.description}>{CATEGORY_DESCRIPTIONS[row.category]}</p>
                    <p className={styles.facts}>
                      {formatMinutes(row.humanMinutes)} of human time. Topics:{' '}
                      {row.topics
                        .slice(0, 4)
                        .map((t) => `${TOPIC_LABELS[t.topic]} (${t.count})`)
                        .join(', ')}
                    </p>
                    <ul className={styles.quotes}>
                      {row.quotes.slice(0, 3).map((quote) => (
                        <li key={quote.callId}>
                          <blockquote dir="auto" lang={quote.language}>
                            {quote.quote}
                          </blockquote>
                          <button type="button" className={styles.link} onClick={() => onOpenCall(quote.callId)}>
                            Open call
                          </button>
                        </li>
                      ))}
                    </ul>
                    <button type="button" className={styles.more} onClick={() => onShowCalls(row.category)}>
                      Show all {formatCount(row.count)} calls
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
