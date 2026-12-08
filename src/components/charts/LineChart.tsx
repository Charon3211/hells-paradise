import { memo, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { formatDateWithDow } from '../../logic/dates';

/**
 * Custom SVG line chart (no chart lib). Lines draw themselves on load
 * (stroke-dashoffset, 700ms); touch scrubbing snaps to the nearest point and
 * shows a tooltip. Two series: est. 1RM + top-set weight.
 */

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  /** y in kg */
  points: { date: string; y: number }[];
}

interface Props {
  series: LineSeries[];
  /** Value suffix, e.g. 'KG' — values already display-unit. */
  unitLabel: string;
  height?: number;
}

const W = 320;
const PAD = { top: 14, right: 10, bottom: 22, left: 38 };

export const LineChart = memo(function LineChart({ series, unitLabel, height = 200 }: Props): JSX.Element {
  const reduced = useReducedMotion();
  const [scrub, setScrub] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);

  const model = useMemo(() => {
    const n = Math.max(...series.map((s) => s.points.length), 1);
    const ys = series.flatMap((s) => s.points.map((p) => p.y));
    const rawMin = ys.length ? Math.min(...ys) : 0;
    const rawMax = ys.length ? Math.max(...ys) : 1;
    const span = rawMax - rawMin || Math.max(1, rawMax * 0.1);
    const min = Math.max(0, rawMin - span * 0.15);
    const max = rawMax + span * 0.1;
    const H = height;
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const x = (i: number): number => (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW) + PAD.left;
    const y = (v: number): number => innerH + PAD.top - ((v - min) / (max - min)) * innerH;
    const ticks = [0, 0.5, 1].map((t) => min + (max - min) * t);
    return { n, min, max, x, y, ticks, H };
  }, [series, height]);

  const yFmt = (v: number): string => (v >= 100 ? String(Math.round(v)) : v.toFixed(1));

  const pointToClient = (e: React.PointerEvent<SVGSVGElement>): number | null => {
    const svg = ref.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const innerW = W - PAD.left - PAD.right;
    const i = Math.round(((vx - PAD.left) / innerW) * (model.n - 1));
    return Math.max(0, Math.min(model.n - 1, i));
  };

  const onScrub = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (series.every((s) => s.points.length === 0)) return;
    const i = pointToClient(e);
    setScrub(i);
  };

  const anyPoints = series.some((s) => s.points.length > 0);
  const scrubDate = scrub != null ? series.find((s) => s.points[scrub])?.points[scrub]?.date : undefined;

  return (
    <div className="chart" style={{ position: 'relative' }}>
      <svg
        ref={ref}
        className="chart__svg"
        viewBox={`0 0 ${W} ${model.H}`}
        role="img"
        aria-label={`Progress chart: ${series.map((s) => `${s.label} from ${yFmt(s.points[0]?.y ?? 0)} to ${yFmt(s.points[s.points.length - 1]?.y ?? 0)} ${unitLabel}`).join(', ')}`}
        onPointerDown={onScrub}
        onPointerMove={(e) => {
          if (e.buttons === 1 || e.pointerType === 'touch') onScrub(e);
        }}
        onPointerLeave={() => setScrub(null)}
        onPointerUp={() => {
          /* keep tooltip until leave for touch taps */
        }}
      >
        {/* grid + y labels */}
        {model.ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={model.y(t)} y2={model.y(t)} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <text x={PAD.left - 6} y={model.y(t) + 3} textAnchor="end" fontSize="8" fill="#5E5258" fontFamily="JetBrains Mono, monospace">
              {yFmt(t)}
            </text>
          </g>
        ))}
        {/* x labels: first, middle, last date */}
        {[0, Math.floor((model.n - 1) / 2), model.n - 1].map((i, k) => {
          const s = series.find((ser) => ser.points[i]);
          if (!s) return null;
          return (
            <text
              key={k}
              x={model.x(i)}
              y={model.H - 8}
              textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}
              fontSize="8"
              fill="#5E5258"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatDateWithDow(s.points[i].date).slice(6)}
            </text>
          );
        })}
        {/* scrub guide */}
        {scrub != null && anyPoints && (
          <line x1={model.x(scrub)} x2={model.x(scrub)} y1={PAD.top} y2={model.H - PAD.bottom} stroke="rgba(255,45,120,0.35)" strokeWidth="1" />
        )}
        {/* series */}
        {series.map((s) => {
          if (s.points.length === 0) return null;
          const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${model.x(i).toFixed(1)},${model.y(p.y).toFixed(1)}`).join('');
          return (
            <g key={s.id}>
              <motion.path
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray="1"
                initial={{ strokeDashoffset: reduced ? 0 : 1 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              />
              {scrub != null && s.points[scrub] != null && (
                <circle cx={model.x(scrub)} cy={model.y(s.points[scrub].y)} r="4" fill={s.color} stroke="#000" strokeWidth="1.5" />
              )}
            </g>
          );
        })}
      </svg>
      {scrub != null && scrubDate != null && (
        <div className="chart__tooltip" style={{ left: `${(model.x(scrub) / W) * 100}%`, top: 18 }}>
          <div style={{ color: '#A89AA0', marginBottom: 2 }}>{formatDateWithDow(scrubDate)}</div>
          {series.map((s) => (
            <div key={s.id} style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
              <span style={{ color: s.color }}>{s.label}</span>
              <span>{s.points[scrub] ? `${yFmt(s.points[scrub].y)} ${unitLabel}` : '—'}</span>
            </div>
          ))}
        </div>
      )}
      <div className="chart__legend">
        {series.map((s) => (
          <span key={s.id} className="legend__item">
            <span className="legend__swatch" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
});
