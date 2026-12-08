import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { MUSCLE_LABELS } from '../data/exercises';
import { computeBests } from '../logic/pr';
import { sessionVolume } from '../logic/volume';
import { formatDateShort } from '../logic/dates';
import { formatWeight, unitLabel } from '../logic/units';
import { useSettingsStore } from '../state/useSettingsStore';
import { getExercise, SPLITS, DAY_ACCENTS } from '../data/exercises';
import type { MuscleGroup, SessionRow } from '../data/types';

type Muscle = MuscleGroup;
const MUSCLE_ORDER: Muscle[] = [
  'chest',
  'back',
  'rear-delts',
  'shoulders',
  'biceps',
  'triceps',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'core',
];

/**
 * PR board: every current record per exercise with the date it was set.
 * Records are recomputed live from the set history — edits and deletions
 * reflect immediately. Shared exercises aggregate across splits.
 */
export function PRScreen(): JSX.Element {
  const unit = useSettingsStore((s) => s.settings.unit);
  const sets = useLiveQuery(() => db.sets.toArray(), [], []);
  const sessions = (useLiveQuery(() => db.sessions.filter((s) => s.finishedAt != null).toArray(), [], []) ?? []) as SessionRow[];
  const [filter, setFilter] = useState<Muscle | 'all'>('all');

  const bests = useMemo(() => computeBests(sets ?? []), [sets]);

  // per-split session volume records
  const splitVolumePRs = useMemo(() => {
    const bySplit = new Map<string, { session: SessionRow; volume: number }>();
    for (const s of sessions ?? []) {
      // session sets: filter global sets
      const sSets = (sets ?? []).filter((x) => x.sessionId === s.id);
      const v = sessionVolume(sSets);
      const cur = bySplit.get(s.splitId);
      if (!cur || v > cur.volume) bySplit.set(s.splitId, { session: s, volume: v });
    }
    return bySplit;
  }, [sessions, sets]);

  const recordCount = useMemo(() => {
    let n = 0;
    for (const b of bests.values()) {
      if (b.topWeight) n++;
      if (b.topE1RM) n++;
      if (b.topSeconds) n++;
      n += b.repsAtWeight.size;
    }
    return n + splitVolumePRs.size;
  }, [bests, splitVolumePRs]);

  const exercisedMuscles = useMemo(() => {
    const set = new Set<Muscle>();
    for (const [id] of bests) set.add(getExercise(id).muscle);
    return MUSCLE_ORDER.filter((m) => set.has(m));
  }, [bests]);

  return (
    <div className="page" data-split="PUL">
      <header className="page-head">
        <div className="page-head__row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label label--hi">RECORDS ON FILE</span>
            <h1 className="title">PR BOARD</h1>
            <span className="label" style={{ color: 'var(--text-mid)' }}>{`${recordCount} ENTRIES // ${unitLabel(unit)}`}</span>
          </div>
        </div>
        <div className="seg" role="tablist" aria-label="filter by muscle" style={{ marginTop: 6, overflowX: 'auto' }}>
          <button className={`seg__opt${filter === 'all' ? ' seg__opt--on' : ''}`} style={{ minWidth: 54 }} role="tab" aria-selected={filter === 'all'} onClick={() => setFilter('all')}>
            ALL
          </button>
          {exercisedMuscles.map((m) => (
            <button
              key={m}
              className={`seg__opt${filter === m ? ' seg__opt--on' : ''}`}
              style={{ minWidth: 54 }}
              role="tab"
              aria-selected={filter === m}
              onClick={() => setFilter(m)}
            >
              {MUSCLE_LABELS[m]}
            </button>
          ))}
        </div>
      </header>

      <div className="page-scroll">
        {sets === undefined ? (
          <div className="stack">
            <div className="skeleton" style={{ height: 90 }} />
            <div className="skeleton" style={{ height: 90 }} />
            <div className="skeleton" style={{ height: 90 }} />
          </div>
        ) : recordCount === 0 ? (
          <div className="glass glass--r28 empty">
            <span className="label" style={{ color: 'var(--text-mid)' }}>NO RECORDS // GO SET ONE</span>
          </div>
        ) : (
          <div className="stack">
            {/* session volume records */}
            <motion.div className="glass glass--r28" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
              <span className="glow-layer" />
              <div className="setting" style={{ gap: 8 }}>
                <span className="label label--pink">SESSION VOLUME RECORDS</span>
                {splitVolumePRs.size === 0 ? (
                  <span className="label" style={{ color: 'var(--text-low)' }}>FINISH A SESSION TO SET ONE</span>
                ) : (
                    [...splitVolumePRs.entries()].map(([sid, { session, volume }]) => (
                      <span key={sid} className="hist-set">
                        <span className="hist-set__ex" style={{ color: DAY_ACCENTS[sid as keyof typeof DAY_ACCENTS]?.hi }}>{`${sid} // ${SPLITS[sid as keyof typeof SPLITS]?.name ?? sid}`}</span>
                        <span className="num">{`${formatWeight(volume, unit)} ${unitLabel(unit)}`}</span>
                        <span className="label" style={{ fontSize: 9 }}>{formatDateShort(session.date)}</span>
                      </span>
                    ))
                  )}
              </div>
            </motion.div>

            {/* per-exercise records */}
            {MUSCLE_ORDER.filter((m) => filter === 'all' || m === filter).map((muscle) => {
              const entries = [...bests.entries()].filter(([id]) => getExercise(id).muscle === muscle);
              if (entries.length === 0) return null;
              return (
                <motion.div
                  key={muscle}
                  className="glass glass--r28"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 30, delay: 0.04 }}
                >
                  <span className="glow-layer" />
                  <div className="setting" style={{ gap: 8 }}>
                    <span className="label label--pink">{MUSCLE_LABELS[muscle]}</span>
                    {entries.map(([id, b]) => {
                      const def = getExercise(id);
                      return (
                        <div key={id} className="stack" style={{ gap: 4 }}>
                          <span className="hist-set" style={{ background: 'rgba(255,45,120,0.06)' }}>
                            <span className="hist-set__ex">{def.name}</span>
                          </span>
                          <div className="stack" style={{ gap: 3, paddingLeft: 8 }}>
                            {b.topWeight && (
                              <RecordRow label={`TOP WEIGHT // ${formatWeight(b.topWeight.weightKg, unit)} ${unitLabel(unit)} × ${b.topWeight.reps ?? 0}`} date={formatDateShort(b.topWeight.date)} />
                            )}
                            {b.topE1RM && (
                              <RecordRow label={`EST. 1RM // ${formatWeight(b.topE1RM.value, unit)} ${unitLabel(unit)} (${b.topE1RM.set.reps ?? 0} × ${formatWeight(b.topE1RM.set.weightKg, unit)})`} date={formatDateShort(b.topE1RM.set.date)} />
                            )}
                            {b.topSeconds && (
                              <RecordRow label={`LONGEST HOLD // ${b.topSeconds.seconds ?? 0}S`} date={formatDateShort(b.topSeconds.date)} />
                            )}
                            {[...b.repsAtWeight.entries()]
                              .sort((x, y) => y[0] - x[0])
                              .slice(0, 3)
                              .map(([w, rec]) => (
                                <RecordRow key={w} label={`${rec.reps} REPS // ${formatWeight(w, unit)} ${unitLabel(unit)}`} date={formatDateShort(rec.set.date)} />
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}

            <span className="label" style={{ color: 'var(--text-low)', textAlign: 'center', padding: '8px 0' }}>
              RECORDS RECOMPUTE LIVE // EDITS APPLY INSTANTLY
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function RecordRow({ label, date }: { label: string; date: string }): JSX.Element {
  return (
    <span className="hist-set" style={{ minHeight: 32, fontSize: 11 }}>
      <span style={{ flex: 1, color: 'var(--text-hi)' }}>{label}</span>
      <span className="label" style={{ fontSize: 9 }}>{date}</span>
    </span>
  );
}
