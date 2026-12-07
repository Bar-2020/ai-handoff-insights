import { CATEGORY_LABELS, TOPIC_LABELS } from '../../../../shared/taxonomy';
import { formatAgo, formatCount, formatMinutes } from '../../lib/format';
import { CATEGORY_COLOR } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './TopFixes.module.css';
import type { TopFixesProps } from './TopFixes.types.ts';

/** Tells where the text comes from and how to rewrite it. The button is in the header, far from this card. */
const REWRITE_HELP = 'It is rewritten every few minutes. "Run summary now" at the top does it right away and does not analyze any calls again.';

/** What to fix first. The model writes the words; every number comes from the counts. */
export function TopFixes({ summary, now, onOpenCall, stale, className }: TopFixesProps) {
  const byline = summary
    ? summary.source === 'llm'
      ? `Written by ${summary.provider} (${summary.model}) ${formatAgo(Date.parse(summary.generatedAt), now)}. Numbers are counted, not generated.`
      : `Written from a template ${formatAgo(Date.parse(summary.generatedAt), now)}: the model's text was unavailable or failed the number check.`
    : null;

  return (
    <Card title="What to fix first" subtitle={[byline, REWRITE_HELP].filter(Boolean).join(' ')} className={className} stale={stale}>
      {!summary ? (
        <p className={styles.empty}>The first summary is written a minute or two after calls are analyzed.</p>
      ) : (
        <>
          <p className={styles.headline}>{summary.headline}</p>
          <ol className={styles.list}>
            {summary.fixes.map((fix, index) => (
              <li key={`${fix.category}-${fix.topic}`} className={styles.fix}>
                <span className={styles.rank}>{index + 1}</span>
                <div className={styles.body}>
                  <h3 className={styles.title}>{fix.title}</h3>
                  <p className={styles.tags}>
                    <span className={styles.swatch} style={{ background: CATEGORY_COLOR[fix.category] }} aria-hidden="true" />
                    {CATEGORY_LABELS[fix.category]}, {TOPIC_LABELS[fix.topic]}
                  </p>
                  <p className={styles.action}>{fix.action}</p>
                  <p className={styles.facts}>
                    {formatCount(fix.calls)} calls, {formatMinutes(fix.humanMinutes)} of human time
                  </p>
                  <div className={styles.example}>
                    <blockquote dir="auto">{fix.exampleQuote}</blockquote>
                    <button type="button" className={styles.link} onClick={() => onOpenCall(fix.exampleCallId)}>
                      Open call
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  );
}
