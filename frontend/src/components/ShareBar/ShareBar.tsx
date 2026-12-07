import { useState } from 'react';
import { CATEGORY_LABELS } from '../../../../shared/taxonomy';
import type { ReasonRow } from '../../api/types';
import { formatCount, formatPercent } from '../../lib/format';
import { CATEGORY_COLOR, FOLD_COLOR, inkOn } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './ShareBar.module.css';
import type { Segment, ShareBarProps } from './ShareBar.types.ts';

const TOP = 5;
/** Below this share a block is too narrow for its label; the tooltip and table carry it. */
const LABEL_MIN_SHARE = 0.07;

/** The top five reasons, then everything else folded into one gray block. */
export function toSegments(reasons: ReasonRow[]): Segment[] {
  const total = reasons.reduce((sum, r) => sum + r.count, 0);
  if (total === 0) return [];
  const sorted = [...reasons].sort((a, b) => b.count - a.count);
  const segments: Segment[] = sorted.slice(0, TOP).map((r) => ({
    key: r.category,
    label: CATEGORY_LABELS[r.category],
    count: r.count,
    share: r.count / total,
    color: CATEGORY_COLOR[r.category],
  }));
  const rest = sorted.slice(TOP).reduce((sum, r) => sum + r.count, 0);
  if (rest > 0) segments.push({ key: 'fold', label: 'All other reasons', count: rest, share: rest / total, color: FOLD_COLOR });
  return segments;
}

export function ShareBar({ reasons, stale, className }: ShareBarProps) {
  const [active, setActive] = useState<string | null>(null);
  const segments = toSegments(reasons);
  const focus = segments.find((s) => s.key === active);

  return (
    <Card
      title="Share of handoffs"
      subtitle="Top five reasons and the rest"
      className={className}
      stale={stale}
      table={() => (
        <table>
          <thead>
            <tr>
              <th>Reason</th>
              <th className="num">Calls</th>
              <th className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {segments.map((s) => (
              <tr key={s.key}>
                <td>{s.label}</td>
                <td className="num">{s.count}</td>
                <td className="num">{formatPercent(s.share, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    >
      {segments.length === 0 ? (
        <p className={styles.empty}>No analyzed calls in this range yet.</p>
      ) : (
        <>
          <div className={styles.wrap} onMouseLeave={() => setActive(null)}>
            <div className={styles.bar} role="list" aria-label="Share of handoffs by reason">
              {segments.map((s) => (
                <div
                  key={s.key}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${s.label}: ${s.count} calls, ${formatPercent(s.share)}`}
                  className={styles.segment}
                  style={{ flexGrow: s.count, background: s.color, color: inkOn(s.key) }}
                  onMouseEnter={() => setActive(s.key)}
                  onFocus={() => setActive(s.key)}
                  onBlur={() => setActive(null)}
                  data-active={active === s.key || undefined}
                >
                  {s.share >= LABEL_MIN_SHARE && formatPercent(s.share)}
                </div>
              ))}
            </div>
            <div className={styles.tooltip} role="status">
              {focus ? (
                <>
                  <strong>{formatPercent(focus.share, 1)}</strong> {focus.label}, {formatCount(focus.count)} calls
                </>
              ) : (
                <span className={styles.hint}>Point at a block for its numbers</span>
              )}
            </div>
          </div>
          <ul className={styles.legend}>
            {segments.map((s) => (
              <li key={s.key}>
                <span className={styles.swatch} style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
