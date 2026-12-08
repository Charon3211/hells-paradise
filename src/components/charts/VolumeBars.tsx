import { memo, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { WeekVolume } from '../../logic/volume';
import { VOLUME_BUCKETS, VOLUME_BUCKET_LABELS } from '../../data/exercises';
import { formatVolume } from '../../logic/units';
import { useSettingsStore } from '../../state/useSettingsStore';
import { formatDateShort } from '../../logic/dates';

const BUCKET_COLORS: Record<string, string> = {
  chest: '#FF2D78',
  back: '#D6247F',
  shoulders: '#B52258',
  arms: '#C4154A',
  legs: '#8A1230',
  core: '#5C0A1E',
};

const W = 320;
const H = 170;
const PAD = { top: 10, right: 8, bottom: 20, left: 8 };

/** Weekly volume, stacked by muscle bucket, growing from the baseline. */
export const VolumeBars = memo(function VolumeBars({ weeks }: { weeks: WeekVolume[] }): JSX.Element {
  const reduced = useReducedMotion();
  const unit = useSettingsStore((s) => s.settings.unit);

  const { innerH, max, barW, x } = useMemo(() => {
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const max = Math.max(1, ...weeks.map((w) => w.total));
    const gap = 6;
    const barW = weeks.length > 0 ? Math.max(8, (innerW - gap * (weeks.length - 1)) / weeks.length) : 0;
    const x = (i: number): number => PAD.left + i * (barW + gap);
    return { innerH, max, barW, x };
  }, [weeks]);

  const label = (i: number): string => formatDateShort(weeks[i].weekStart);

  return (
    <div className="chart">
      <svg
        className="chart__svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Weekly volume by muscle group, last ${weeks.length} weeks. Latest week: ${formatVolume(weeks[weeks.length - 1]?.total ?? 0, unit)} ${unit}.`}
      >
        <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        {weeks.map((w, i) => {
          const totalH = (w.total / max) * innerH;
          let acc = 0;
          return (
            <g key={w.weekStart}>
              {VOLUME_BUCKETS.map((bucket, bi) => {
                const v = w.buckets[bucket];
                if (v <= 0) return null;
                const segH = (v / max) * innerH;
                const yTop = H - PAD.bottom - totalH + acc;
                acc += segH;
                return (
                  <motion.rect
                    key={bucket}
                    x={x(i)}
                    y={yTop}
                    width={barW}
                    height={Math.max(1, segH - 1)}
                    rx="2"
                    fill={BUCKET_COLORS[bucket]}
                    initial={reduced ? { scaleY: 1 } : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 30, delay: i * 0.05 + bi * 0.03 }}
                    style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}
                  />
                );
              })}
              <text x={x(i) + barW / 2} y={H - 7} textAnchor="middle" fontSize="7.5" fill="#5E5258" fontFamily="JetBrains Mono, monospace">
                {i % 2 === 0 ? label(i) : ''}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="chart__legend">
        {VOLUME_BUCKETS.map((b) => (
          <span key={b} className="legend__item">
            <span className="legend__swatch" style={{ background: BUCKET_COLORS[b] }} />
            {VOLUME_BUCKET_LABELS[b]}
          </span>
        ))}
      </div>
    </div>
  );
});
