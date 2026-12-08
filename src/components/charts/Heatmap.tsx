import { memo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { HeatmapCell } from '../../logic/volume';
import { formatDateFull, todayStr } from '../../logic/dates';
import { formatVolume } from '../../logic/units';
import { useSettingsStore } from '../../state/useSettingsStore';

const DOW = ['', 'MON', '', 'WED', '', 'FRI', ''];

/** 12-week GitHub-style consistency grid; cells fade in diagonally. */
export const Heatmap = memo(function Heatmap({ grid }: { grid: HeatmapCell[][] }): JSX.Element {
  const reduced = useReducedMotion();
  const [tip, setTip] = useState<{ date: string; volume: number } | null>(null);
  const unit = useSettingsStore((s) => s.settings.unit);
  const today = todayStr();

  return (
    <div className="heatmap">
      <div style={{ display: 'flex' }}>
        <div className="heatmap__dow" aria-hidden="true">
          {DOW.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <div
          className="heatmap__grid"
          role="img"
          aria-label={`12-week consistency heatmap. ${
            grid.flat().filter((c) => c.level > 0).length
          } active days.`}
        >
          {grid.map((row, d) =>
            row.map((cell, w) => (
              <motion.div
                key={cell.date}
                className={`heatmap__cell${cell.date === today ? ' heatmap__cell--today' : ''}${cell.future ? ' heatmap__cell--future' : ''}`}
                data-level={cell.level}
                initial={reduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25, delay: (w + d) * 0.035, ease: [0.22, 1, 0.36, 1] }}
                onPointerEnter={() => !cell.future && setTip({ date: cell.date, volume: cell.volume })}
                onPointerDown={() => setTip({ date: cell.date, volume: cell.volume })}
              />
            )),
          )}
        </div>
      </div>
      <div style={{ minHeight: 22, paddingTop: 8 }}>
        {tip ? (
          <span className="label" style={{ color: 'var(--text-mid)' }}>
            {formatDateFull(tip.date)} // {tip.volume > 0 ? `${formatVolume(tip.volume, unit)} ${unit === 'kg' ? 'KG' : 'LB'}` : 'REST'}
          </span>
        ) : (
          <span className="label" style={{ color: 'var(--text-low)' }}>
            TAP A CELL // 12-WEEK GRID
          </span>
        )}
      </div>
    </div>
  );
});
