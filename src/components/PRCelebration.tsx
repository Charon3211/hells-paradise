import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAppStore } from '../state/useAppStore';
import { PR_LABELS } from '../logic/pr';
import { formatWeight, unitLabel } from '../logic/units';
import { useSettingsStore } from '../state/useSettingsStore';
import { Monogram } from './icons';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

/** 2D particle ring — the always-available fallback; 3D shockwave rides on top. */
function ParticleRing(): JSX.Element {
  const reduced = useReducedMotion();
  const dots = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 70 + Math.random() * 46;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          size: 4 + Math.random() * 4,
          delay: i * 0.018,
        };
      }),
    [],
  );
  return (
    <div className="celebration__particles" aria-hidden="true">
      {dots.map((d, i) => (
        <motion.span
          key={i}
          className="celebration__particle"
          style={{ width: d.size, height: d.size }}
          initial={reduced ? { opacity: 0.9 } : { x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={reduced ? { opacity: 0 } : { x: d.dx, y: d.dy, opacity: 0, scale: 0.3 }}
          transition={reduced ? { duration: 0.4 } : { type: 'spring', stiffness: 260, damping: 26, delay: d.delay }}
        />
      ))}
    </div>
  );
}

/**
 * PR moment: brief, skippable, never blocks the next set (auto-dismisses in
 * ~1.8s, tap dismisses instantly). One celebration batches all PRs of a set.
 */
export function PRCelebration(): JSX.Element | null {
  const queue = useAppStore((s) => s.prQueue);
  const dismiss = useAppStore((s) => s.dismissCelebration);
  const unit = useSettingsStore((s) => s.settings.unit);
  const current = queue[0];

  useEffect(() => {
    if (!current) return;
    const t = window.setTimeout(dismiss, 1900);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;

  return (
    <AnimatePresence>
      <motion.div
        key={current.map((p) => p.setId ?? p.type).join('|')}
        className="celebration"
        onClick={dismiss}
        role="alert"
        aria-live="assertive"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
      >
        <motion.div
          className="glass glass--r36 glass--active celebration__card"
          initial={{ scale: 0.7, y: 30, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ scale: 0.9, y: 12, opacity: 0 }}
          transition={SPRING}
        >
          <span className="glow-layer" />
          <ParticleRing />
          <motion.div className="celebration__badge" initial={{ rotate: -8 }} animate={{ rotate: 0 }} transition={SPRING}>
            <Monogram size={88} />
          </motion.div>
          <h2 className="title" style={{ color: 'var(--day-hi, #FF5CA0)', fontSize: '1.6rem' }}>
            PERSONAL RECORD
          </h2>
          <div className="celebration__lines">
            {current.map((pr, i) => (
              <motion.span
                key={i}
                className="celebration__line num"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 + i * 0.06, duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {formatPRLine(pr, unit)}
              </motion.span>
            ))}
          </div>
          <span className="label" style={{ marginTop: 4 }}>
            TAP TO CONTINUE
          </span>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function formatPRLine(pr: { type: keyof typeof PR_LABELS; value: number; reps?: number; weightKg?: number; seconds?: number }, unit: 'kg' | 'lb'): string {
  switch (pr.type) {
    case 'weight':
      return `${PR_LABELS.weight} // ${formatWeight(pr.value, unit)} ${unitLabel(unit)} × ${pr.reps ?? 0}`;
    case 'e1rm':
      return `${PR_LABELS.e1rm} // ${formatWeight(pr.value, unit)} ${unitLabel(unit)}`;
    case 'rep':
      return `${PR_LABELS.rep} // ${pr.reps ?? 0} × ${formatWeight(pr.weightKg ?? 0, unit)} ${unitLabel(unit)}`;
    case 'duration':
      return `${PR_LABELS.duration} // ${pr.seconds ?? 0}S`;
    case 'volume':
      return `${PR_LABELS.volume} // ${formatWeight(pr.value, unit)} ${unitLabel(unit)}`;
    default:
      return PR_LABELS[pr.type];
  }
}
