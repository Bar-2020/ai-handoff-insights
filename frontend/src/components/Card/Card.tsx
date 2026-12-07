import { useId, useState } from 'react';
import styles from './Card.module.css';
import type { CardProps } from './Card.types.ts';

export function Card({ title, subtitle, actions, table, stale = false, className, children }: CardProps) {
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-labelledby={titleId}>
      <header className={styles.header}>
        <div>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        <div className={styles.actions}>
          {actions}
          {table && (
            <button type="button" className={styles.toggle} aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
              {asTable ? 'Chart' : 'Table'}
            </button>
          )}
        </div>
      </header>
      <div className={stale ? `${styles.body} ${styles.stale}` : styles.body}>{asTable && table ? table() : children}</div>
    </section>
  );
}
