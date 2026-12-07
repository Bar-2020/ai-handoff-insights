import { formatChange, formatCount, formatMinutes, formatPercent, formatPoints } from '../../lib/format';
import styles from './KpiTiles.module.css';
import type { KpiTilesProps, TileSpec } from './KpiTiles.types.ts';

const PERIOD: Record<KpiTilesProps['range'], string> = { '24h': 'previous 24 hours', '7d': 'previous 7 days', '30d': 'previous 30 days' };

/** Changes smaller than `tolerance` read as flat, so "-0.0 pts" never shows an arrow. */
function direction(current: number, previous: number, tolerance: number): TileSpec['direction'] {
  if (Math.abs(current - previous) < tolerance) return 'flat';
  return current > previous ? 'up' : 'down';
}

export function buildTiles({ kpis, previous, failedCalls, analyzedCalls }: KpiTilesProps): TileSpec[] {
  const hasPrevious = previous.totalCalls > 0;
  return [
    {
      label: 'Handled by AI alone',
      value: formatPercent(kpis.containmentRate, 1),
      delta: hasPrevious ? formatPoints(kpis.containmentRate - previous.containmentRate) : null,
      direction: direction(kpis.containmentRate, previous.containmentRate, 0.0005),
      upIsGood: true,
      note: `Calls the AI finished with no handoff, of ${formatCount(kpis.totalCalls)} calls`,
    },
    {
      label: 'Handoffs per 100 calls',
      value: kpis.handoffsPer100.toFixed(1),
      delta: hasPrevious ? formatChange(kpis.handoffsPer100, previous.handoffsPer100) : null,
      direction: direction(kpis.handoffsPer100, previous.handoffsPer100, Math.abs(previous.handoffsPer100) * 0.005),
      upIsGood: false,
      note: 'Transferred to the human queue',
    },
    {
      label: 'Human time after handoff',
      value: formatMinutes(kpis.humanMinutes),
      delta: hasPrevious ? formatChange(kpis.humanMinutes, previous.humanMinutes) : null,
      direction: direction(kpis.humanMinutes, previous.humanMinutes, Math.abs(previous.humanMinutes) * 0.005),
      upIsGood: false,
      note: 'Human agent talk time after the handoff',
    },
    {
      label: 'Avoidable handoffs',
      value: formatPercent(kpis.forcedShare),
      delta: hasPrevious ? formatPoints(kpis.forcedShare - previous.forcedShare) : null,
      direction: direction(kpis.forcedShare, previous.forcedShare, 0.0005),
      upIsGood: false,
      note: `${formatCount(analyzedCalls)} of ${formatCount(failedCalls)} failed calls analyzed`,
    },
  ];
}

function tone(tile: TileSpec): string {
  if (tile.direction === 'flat' || tile.delta === null) return styles.neutral!;
  return (tile.direction === 'up') === tile.upIsGood ? styles.good! : styles.bad!;
}

export function KpiTiles(props: KpiTilesProps) {
  return (
    <section className={styles.row} aria-label="Key numbers">
      {buildTiles(props).map((tile) => (
        <article key={tile.label} className={styles.tile}>
          <h3 className={styles.label}>{tile.label}</h3>
          <p className={styles.value}>{tile.value}</p>
          <p className={`${styles.delta} ${tone(tile)}`}>
            {tile.delta === null ? (
              'No earlier data'
            ) : tile.direction === 'flat' ? (
              `No change vs ${PERIOD[props.range]}`
            ) : (
              <>
                <span aria-hidden="true">{tile.direction === 'up' ? '▲' : '▼'}</span>{' '}
                {tile.delta} vs {PERIOD[props.range]}
              </>
            )}
          </p>
          <p className={styles.note}>{tile.note}</p>
        </article>
      ))}
    </section>
  );
}
