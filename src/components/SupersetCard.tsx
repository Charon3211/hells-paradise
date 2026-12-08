import { memo, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { ExerciseDef, SetRow } from '../data/types';
import type { LastPerformance } from '../logic/autofill';
import { ghostSet } from '../logic/autofill';
import type { Unit } from '../logic/units';
import { Stepper } from './Stepper';
import { defaultDraft, formatSetSummary, ghostLine, type DraftSet } from './ExerciseCard';
import { IconCheck, IconTrash } from './icons';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

interface Props {
  defA: ExerciseDef;
  defB: ExerciseDef;
  number: number;
  setsA: SetRow[];
  setsB: SetRow[];
  lastA: LastPerformance | null;
  lastB: LastPerformance | null;
  unit: Unit;
  prSetIds: Set<number>;
  stagger: number;
  onLogPair: (a: DraftSet, b: DraftSet, index: number) => void;
  onDeletePair: (index: number) => void;
}

/**
 * Tricep Superset: two linked exercises logged together as A/B pairs and
 * visually bracketed (left brace + SUPERSET pill). One LOG writes both rows
 * under a shared index; deleting a pair removes both sides.
 */
export const SupersetCard = memo(function SupersetCard({
  defA,
  defB,
  number,
  setsA,
  setsB,
  lastA,
  lastB,
  unit,
  prSetIds,
  stagger,
  onLogPair,
  onDeletePair,
}: Props): JSX.Element {
  const reduced = useReducedMotion();
  const pairCount = Math.max(setsA.length, setsB.length);
  const [draftA, setDraftA] = useState<DraftSet>(() => defaultDraft(defA, ghostSet(lastA, setsA.length)));
  const [draftB, setDraftB] = useState<DraftSet>(() => defaultDraft(defB, ghostSet(lastB, setsB.length)));
  const [warmup, setWarmup] = useState(false);
  const [touched, setTouched] = useState(false);

  const ghostA = ghostSet(lastA, setsA.length);
  const ghostB = ghostSet(lastB, setsB.length);

  useEffect(() => {
    if (!touched) {
      setDraftA(defaultDraft(defA, ghostA));
      setDraftB(defaultDraft(defB, ghostB));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairCount, lastA, lastB]);

  const log = (): void => {
    onLogPair(draftA, draftB, pairCount);
    setTouched(false);
  };

  const pairRows = Array.from({ length: pairCount }, (_, i) => ({
    a: setsA[i],
    b: setsB[i],
  }));

  return (
    <motion.div
      className="glass glass--r28 ex-card glass--active"
      layout
      initial={{ opacity: 0, y: reduced ? 0 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30, delay: reduced ? 0 : stagger * 0.05 }}
    >
      <span className="glow-layer" />
      <span className="superset-brace" aria-hidden="true" />
      <div className="ex-card__head" style={{ cursor: 'default' }}>
        <span className="ex-card__num">{String(number).padStart(2, '0')}</span>
        <span className="ex-card__name-wrap">
          <span className="ex-card__name">{defA.name} + {defB.name}</span>
          <span className="ex-card__meta">
            <span className="chip chip--pr" style={{ background: 'none', border: `1px solid ${'var(--day, #FF2D78)'}55`, color: 'var(--day-hi, #FF5CA0)' }}>
              SUPERSET
            </span>
            <span className="label" style={{ fontSize: 9 }}>{`TRICEPS // A/B`}</span>
          </span>
        </span>
      </div>

      <div className="ex-card__body">
        {/* logged pairs */}
        {pairRows.map((pair, i) => (
          <motion.div
            key={i}
            className="set-row set-row--logged"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={SPRING}
          >
            <div className="set-row__head">
              <span className="set-row__id num">{`PAIR ${String(i + 1).padStart(2, '0')}${pair.a?.warmup || pair.b?.warmup ? ' // W/U' : ''}`}</span>
              <span className="row" style={{ gap: 6 }}>
                {(prSetIds.has(pair.a?.id as number) || prSetIds.has(pair.b?.id as number)) && <span className="chip chip--pr">PR</span>}
                <button
                  className="icon-btn"
                  style={{ minHeight: 36, minWidth: 36 }}
                  aria-label={`delete superset pair ${i + 1}`}
                  onClick={() => onDeletePair(i)}
                >
                  <IconTrash size={16} />
                </button>
              </span>
            </div>
            <div className="superset-cols">
              <div className="set-row__field">
                <span className="label" style={{ fontSize: 9, color: 'var(--day-hi, #FF5CA0)' }}>A // {defA.name}</span>
                <span className="num" style={{ fontSize: 15, color: 'var(--text-hi)' }}>{pair.a ? formatSetSummary(pair.a, unit) : '—'}</span>
              </div>
              <div className="set-row__field">
                <span className="label" style={{ fontSize: 9, color: 'var(--day-hi, #FF5CA0)' }}>B // {defB.name}</span>
                <span className="num" style={{ fontSize: 15, color: 'var(--text-hi)' }}>{pair.b ? formatSetSummary(pair.b, unit) : '—'}</span>
              </div>
            </div>
          </motion.div>
        ))}

        {/* draft pair */}
        <div className="set-row">
          <div className="set-row__head">
            <span className="set-row__id num">{`PAIR ${String(pairCount + 1).padStart(2, '0')}`}</span>
            <button
              className={`chip chip--wu${warmup ? ' chip--wu-on' : ''}`}
              onClick={() => setWarmup((w) => !w)}
              aria-pressed={warmup}
              aria-label="toggle warm-up pair"
            >
              W/U
            </button>
          </div>
          <div className="superset-cols">
            <div className="set-row__field">
              <Stepper
                label={`A // ${defA.name.split(' ')[defA.name.split(' ').length - 1]}`}
                value={draftA.weightKg}
                onChange={(v) => {
                  setDraftA((d) => ({ ...d, weightKg: v }));
                  setTouched(true);
                }}
                mode="kg-value"
                unit={unit}
                ariaLabel={`superset A weight for ${defA.name}`}
              />
              <div style={{ height: 8 }} />
              <Stepper
                label="A REPS"
                value={draftA.reps ?? 0}
                onChange={(v) => {
                  setDraftA((d) => ({ ...d, reps: Math.round(v) }));
                  setTouched(true);
                }}
                step={1}
                decimals={0}
                ariaLabel={`superset A reps for ${defA.name}`}
              />
            </div>
            <div className="set-row__field">
              <Stepper
                label={`B // ${defB.name.split(' ')[defB.name.split(' ').length - 1]}`}
                value={draftB.weightKg}
                onChange={(v) => {
                  setDraftB((d) => ({ ...d, weightKg: v }));
                  setTouched(true);
                }}
                mode="kg-value"
                unit={unit}
                ariaLabel={`superset B weight for ${defB.name}`}
              />
              <div style={{ height: 8 }} />
              <Stepper
                label="B REPS"
                value={draftB.reps ?? 0}
                onChange={(v) => {
                  setDraftB((d) => ({ ...d, reps: Math.round(v) }));
                  setTouched(true);
                }}
                step={1}
                decimals={0}
                ariaLabel={`superset B reps for ${defB.name}`}
              />
            </div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="set-row__ghost set-row__ghost--on">{ghostLine(ghostA, unit) ?? 'A // FIRST TIME'}</span>
            <span className="set-row__ghost set-row__ghost--on">{ghostLine(ghostB, unit) ?? 'B // FIRST TIME'}</span>
          </div>
          <motion.button
            type="button"
            className="set-row__check"
            onClick={log}
            whileTap={{ scale: 0.9 }}
            transition={SPRING}
            aria-label={`log superset pair ${pairCount + 1}`}
          >
            <IconCheck size={22} />
            <span className="label" style={{ fontSize: 9, marginTop: 2 }}>
              LOG A+B
            </span>
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
});
