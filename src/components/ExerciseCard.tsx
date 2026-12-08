import { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ExerciseDef, SetRow } from '../data/types';
import type { LastPerformance } from '../logic/autofill';
import { ghostSet } from '../logic/autofill';
import { formatWeight, unitLabel, type Unit } from '../logic/units';
import { MUSCLE_LABELS } from '../data/exercises';
import { Stepper } from './Stepper';
import { IconChevronDown, IconCheck, IconTrash } from './icons';

export interface DraftSet {
  weightKg: number;
  reps?: number;
  seconds?: number;
  rpe?: number;
  warmup: boolean;
}

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

/** "80 KG × 8" / "BW × 12 (+5)" / "45S" */
export function formatSetSummary(set: SetRow, unit: Unit): string {
  const exType: string = set.seconds != null ? 'timed' : 'reps';
  if (exType === 'timed') return `${set.seconds ?? 0}S`;
  const w = formatWeight(set.weightKg, unit);
  return set.weightKg > 0 ? `${w} × ${set.reps ?? 0}` : `BW × ${set.reps ?? 0}`;
}

function defaultDraft(def: ExerciseDef, ghost: SetRow | null): DraftSet {
  if (ghost) {
    return {
      weightKg: ghost.weightKg,
      reps: ghost.reps,
      seconds: ghost.seconds,
      warmup: false,
    };
  }
  switch (def.type) {
    case 'timed':
      return { weightKg: 0, seconds: 30, warmup: false };
    case 'bodyweight':
      return { weightKg: 0, reps: 8, warmup: false };
    default:
      return { weightKg: 20, reps: 8, warmup: false };
  }
}

function ghostLine(ghost: SetRow | null, unit: Unit): string | null {
  if (!ghost) return null;
  if (ghost.seconds != null) return `LAST: ${ghost.seconds}S`;
  if (ghost.weightKg > 0) return `LAST: ${formatWeight(ghost.weightKg, unit)} ${unitLabel(unit)} × ${ghost.reps ?? 0}`;
  return `LAST: BW × ${ghost.reps ?? 0}`;
}

interface Props {
  def: ExerciseDef;
  number: number;
  sets: SetRow[];
  last: LastPerformance | null;
  unit: Unit;
  prSetIds: Set<number>;
  stagger: number;
  onLog: (draft: DraftSet, index: number) => void;
  onDelete: (setId: number) => void;
}

/**
 * One exercise on the Today screen: expand/collapse with layout animation,
 * logged rows, auto-filled draft row with ghost of last time, big check.
 */
export const ExerciseCard = memo(function ExerciseCard({
  def,
  number,
  sets,
  last,
  unit,
  prSetIds,
  stagger,
  onLog,
  onDelete,
}: Props): JSX.Element {
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(true);
  const [warmup, setWarmup] = useState(false);
  const [showRpe, setShowRpe] = useState(false);
  const [rpe, setRpe] = useState(7.5);
  const [touched, setTouched] = useState(false);
  const [draft, setDraft] = useState<DraftSet>(() => defaultDraft(def, ghostSet(last, sets.length)));

  const nextIndex = sets.length;
  const ghost = ghostSet(last, nextIndex);

  // auto-fill each new set from the last session's matching set
  useEffect(() => {
    if (!touched) setDraft(defaultDraft(def, ghost));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextIndex, last]);

  const log = (): void => {
    onLog({ ...draft, rpe: showRpe ? rpe : undefined, warmup }, nextIndex);
    setTouched(false);
  };

  const lastSummary = sets.length > 0 ? formatSetSummary(sets[sets.length - 1], unit) : null;

  return (
    <motion.div
      className={`glass glass--r28 ex-card${open ? ' glass--active' : ''}`}
      layout
      initial={{ opacity: 0, y: reduced ? 0 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30, delay: reduced ? 0 : stagger * 0.05 }}
    >
      <span className="glow-layer" />
      <motion.button
        type="button"
        className="ex-card__head"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${def.name}, ${sets.length} sets logged`}
        whileTap={{ scale: 0.99 }}
        layout
      >
        <span className="ex-card__num">{String(number).padStart(2, '0')}</span>
        <span className="ex-card__name-wrap">
          <span className="ex-card__name">{def.name}</span>
          <span className="ex-card__meta">
            <span className="chip">{MUSCLE_LABELS[def.muscle]}</span>
            {sets.length > 0 && <span className="label" style={{ fontSize: 9 }}>{`SET 0${sets.length} // ${lastSummary}`}</span>}
          </span>
        </span>
        <motion.span
          className="ex-card__chevron"
          animate={{ rotate: open ? 0 : -90 }}
          transition={SPRING}
        >
          <IconChevronDown size={18} />
        </motion.span>
      </motion.button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="ex-card__body"
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
          >
            {/* logged sets */}
            {sets.map((s, i) => (
              <motion.div
                key={s.id}
                className={`set-row set-row--logged`}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={SPRING}
              >
                <motion.span
                  aria-hidden="true"
                  className="set-row__sweep"
                  style={{ position: 'absolute', inset: 0 }}
                  initial={{ x: '-100%' }}
                  animate={{ x: '100%' }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
                <div className="set-row__head">
                  <span className="set-row__id num">{`SET ${String(i + 1).padStart(2, '0')}${s.warmup ? ' // W/U' : ''}`}</span>
                  <span className="row" style={{ gap: 6 }}>
                    {prSetIds.has(s.id as number) && <span className="chip chip--pr">PR</span>}
                    <button className="icon-btn" style={{ minHeight: 36, minWidth: 36 }} aria-label={`delete set ${i + 1}`} onClick={() => onDelete(s.id as number)}>
                      <IconTrash size={16} />
                    </button>
                  </span>
                </div>
                <div className="row row--between">
                  <span className="num" style={{ fontSize: 16, color: 'var(--text-hi)' }}>{formatSetSummary(s, unit)}</span>
                  {s.rpe != null && <span className="label" style={{ fontSize: 9 }}>RPE {s.rpe}</span>}
                </div>
              </motion.div>
            ))}

            {/* draft row */}
            <div className="set-row">
              <div className="set-row__head">
                <span className="set-row__id num">{`SET ${String(nextIndex + 1).padStart(2, '0')}`}</span>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    className={`chip chip--wu${warmup ? ' chip--wu-on' : ''}`}
                    onClick={() => setWarmup((w) => !w)}
                    aria-pressed={warmup}
                    aria-label="toggle warm-up set"
                  >
                    W/U
                  </button>
                  <button
                    className={`chip${showRpe ? ' chip--wu-on' : ''}`}
                    onClick={() => setShowRpe((r) => !r)}
                    aria-pressed={showRpe}
                    aria-label="toggle RPE input"
                  >
                    RPE
                  </button>
                </div>
              </div>
              <div className="set-row__fields">
                {def.type === 'timed' ? (
                  <div className="set-row__field">
                    <Stepper
                      label="HOLD"
                      value={draft.seconds ?? 0}
                      onChange={(v) => {
                        setDraft((d) => ({ ...d, seconds: Math.round(v) }));
                        setTouched(true);
                      }}
                      step={5}
                      decimals={0}
                      suffix="S"
                      ariaLabel="hold seconds"
                    />
                  </div>
                ) : (
                  <>
                    <div className="set-row__field">
                      <Stepper
                        label={def.type === 'bodyweight' ? 'ADDED' : 'WEIGHT'}
                        value={draft.weightKg}
                        onChange={(v) => {
                          setDraft((d) => ({ ...d, weightKg: v }));
                          setTouched(true);
                        }}
                        mode="kg-value"
                        unit={unit}
                        ariaLabel="weight"
                      />
                    </div>
                    <div className="set-row__field">
                      <Stepper
                        label="REPS"
                        value={draft.reps ?? 0}
                        onChange={(v) => {
                          setDraft((d) => ({ ...d, reps: Math.round(v) }));
                          setTouched(true);
                        }}
                        step={1}
                        decimals={0}
                        ariaLabel="reps"
                      />
                    </div>
                  </>
                )}
              </div>
              {showRpe && (
                <Stepper
                  label="RPE"
                  value={rpe}
                  onChange={(v) => {
                    setRpe(v);
                    setTouched(true);
                  }}
                  step={0.5}
                  decimals={1}
                  max={10}
                  suffix="RPE"
                  ariaLabel="rate of perceived exertion"
                />
              )}
              {ghost && (
                <span className={`set-row__ghost${ghostLine(ghost, unit) ? ' set-row__ghost--on' : ''}`}>
                  {ghostLine(ghost, unit)} · {def.type === 'bodyweight' ? 'BW' : unitLabel(unit)}
                </span>
              )}
              <motion.button
                type="button"
                className="set-row__check"
                onClick={log}
                whileTap={{ scale: 0.9 }}
                transition={SPRING}
                aria-label={`log set ${nextIndex + 1}`}
              >
                <IconCheck size={22} />
                <span className="label" style={{ fontSize: 9, marginTop: 2 }}>
                  LOG
                </span>
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});

export { defaultDraft, ghostLine };
