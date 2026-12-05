import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TimeRange, TrendPoint } from '../../api/types';
import { formatCount } from '../../lib/format';
import { PRIMARY_COLOR } from '../../theme/palette';
import { Card } from '../Card/Card';
import styles from './ContainmentTrend.module.css';
import type { ChartPoint, ContainmentTrendProps } from './ContainmentTrend.types';

/** Axis top: a round 10 above the highest point, so small changes stay visible. Starts at 0. */
export function axisTicks(points: ChartPoint[]): number[] {
  const max = Math.max(0, ...points.map((p) => p.containment ?? 0));
  const top = Math.min(100, Math.max(10, Math.ceil((max + 2) / 10) * 10));
  const step = top > 50 ? 20 : 10;
  return Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step).concat(top % step ? [top] : []);
}

export function toChartPoints(trend: TrendPoint[], range: TimeRange): ChartPoint[] {
  const label = (iso: string) =>
    range === '24h'
      ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
      : new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  return trend.map((point) => ({
    bucket: point.bucket,
    label: label(point.bucket),
    calls: point.calls,
    containment: point.calls > 0 ? Math.round(point.containmentRate * 1000) / 10 : null,
  }));
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}

function TrendTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipValue}>
        <span className={styles.key} style={{ background: PRIMARY_COLOR }} aria-hidden="true" />
        <strong>{point.containment === null ? 'no calls' : `${point.containment}%`}</strong> contained
      </div>
      <div className={styles.tooltipMeta}>
        {point.label}, {formatCount(point.calls)} calls
      </div>
    </div>
  );
}

interface DotProps {
  cx?: number;
  cy?: number;
  index?: number;
  value?: number | null;
}

export function ContainmentTrend({ trend, range, stale, className }: ContainmentTrendProps) {
  const points = toChartPoints(trend, range);
  const lastIndex = points.findLastIndex((p) => p.containment !== null);
  const ticks = axisTicks(points);

  // Only the latest point gets a marker and a label; the axis and tooltip carry the rest.
  const EndDot = ({ cx, cy, index, value }: DotProps) =>
    index === lastIndex && cx !== undefined && cy !== undefined && value != null ? (
      <g key="end">
        <circle cx={cx} cy={cy} r={4} fill={PRIMARY_COLOR} stroke="var(--surface)" strokeWidth={2} />
        <text x={cx - 8} y={cy - 10} textAnchor="end" className={styles.endLabel}>
          {value}%
        </text>
      </g>
    ) : (
      <g key={index} />
    );

  return (
    <Card
      title="Containment rate over time"
      subtitle={range === '24h' ? 'Share of calls the AI finished alone, per hour (UTC)' : 'Share of calls the AI finished alone, per day (UTC)'}
      className={className}
      stale={stale}
      table={() => (
        <table>
          <thead>
            <tr>
              <th>{range === '24h' ? 'Hour' : 'Day'}</th>
              <th className="num">Calls</th>
              <th className="num">Containment</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.bucket}>
                <td>{p.label}</td>
                <td className="num">{p.calls}</td>
                <td className="num">{p.containment === null ? '' : `${p.containment}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    >
      <div className={styles.chart}>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={points} margin={{ top: 24, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--axis)' }}
              tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
              minTickGap={24}
            />
            <YAxis
              domain={[0, ticks.at(-1) ?? 100]}
              ticks={ticks}
              tickFormatter={(v: number) => `${v}%`}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
            />
            <Tooltip cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }} content={<TrendTooltip />} isAnimationActive={false} />
            <Line
              type="monotone"
              dataKey="containment"
              stroke={PRIMARY_COLOR}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={EndDot}
              activeDot={{ r: 5, fill: PRIMARY_COLOR, stroke: 'var(--surface)', strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
