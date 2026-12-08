import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { DAY_ACCENTS, MUSCLE_LABELS, SPLITS, getExercise } from '../data/exercises';
import type { BodyweightRow, SessionRow, SetRow } from '../data/types';
import { currentStreak, heatmapGrid, sessionVolume, sessionsThisWeek, trainingDates, weeklyVolume } from '../logic/volume';
import { formatDateFull, formatDateShort, todayStr } from '../logic/dates';
import { formatVolume, formatWeight, unitLabel } from '../logic/units';
import { useSettingsStore } from '../state/useSettingsStore';
import { useAppStore } from '../state/useAppStore';
import { Heatmap } from '../components/charts/Heatmap';
import { VolumeBars } from '../components/charts/VolumeBars';
import { ConfirmDialog, Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { IconChevron, IconChevronDown, IconPencil, IconTrash } from '../components/icons';
import { deleteSet, updateSet, deleteSession, addBodyweight, deleteBodyweight } from '../services/session';
import { Monogram } from '../components/icons';

type Segment = 'trends' | 'history' | 'body';

const PAGE = 10;

export function ProgressScreen(): JSX.Element {
  const [segment, setSegment] = useState<Segment>('trends');
  const unit = useSettingsStore((s) => s.settings.unit);

  const sessions = useLiveQuery(() => db.sessions.orderBy('date').reverse().toArray(), [], []);
  const sets = useLiveQuery(() => db.sets.toArray(), [], []);
  const recoveryRows = useLiveQuery(() => db.recovery.toArray(), [], []);
  const bodyweight = useLiveQuery(() => db.bodyweight.orderBy('date').reverse().toArray(), [], []);
  const items = useSettingsStore((s) => s.settings.recoveryItems);

  const loading = sessions === undefined || sets === undefined;

  return (
    <div className="page" data-split="PSH">
      <header className="page-head">
        <div className="page-head__row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label label--hi">PROGRESS TELEMETRY</span>
            <h1 className="title">PROGRESS</h1>
          </div>
        </div>
        <div className="seg" role="tablist" aria-label="progress sections" style={{ marginTop: 6 }}>
          {(
            [
              ['trends', 'TRENDS'],
              ['history', 'HISTORY'],
              ['body', 'BODY'],
            ] as [Segment, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={segment === key}
              className={`seg__opt${segment === key ? ' seg__opt--on' : ''}`}
              onClick={() => setSegment(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="page-scroll">
        {loading ? (
          <div className="stack">
            <div className="skeleton" style={{ height: 88 }} />
            <div className="skeleton" style={{ height: 200 }} />
            <div className="skeleton" style={{ height: 140 }} />
          </div>
        ) : segment === 'trends' ? (
          <Trends sessions={sessions ?? []} sets={sets ?? []} recoveryCount={items.length} recoveryRows={recoveryRows ?? []} unit={unit} />
        ) : segment === 'history' ? (
          <History sessions={sessions ?? []} sets={sets ?? []} unit={unit} />
        ) : (
          <BodyLog rows={bodyweight ?? []} unit={unit} />
        )}
      </div>
    </div>
  );
}

/* ---------------- TRENDS ---------------- */

const Trends = memo(function Trends({
  sessions,
  sets,
  recoveryRows,
  recoveryCount,
  unit,
}: {
  sessions: SessionRow[];
  sets: SetRow[];
  recoveryRows: { date: string; checked: string[] }[];
  recoveryCount: number;
  unit: 'kg' | 'lb';
}): JSX.Element {
  const navigate = useNavigate();
  const today = todayStr();

  const active = useMemo(() => {
    const set = new Set<string>([...trainingDates(sets), ...sessions.map((s) => s.date)]);
    for (const r of recoveryRows) {
      if (r.checked.length >= recoveryCount) set.add(r.date);
    }
    return set;
  }, [sets, sessions, recoveryRows, recoveryCount]);

  const weeks = useMemo(() => weeklyVolume(sets, 8, today), [sets, today]);
  const grid = useMemo(() => heatmapGrid(sets, 12, today), [sets, today]);
  const weekVol = weeks[weeks.length - 1]?.total ?? 0;

  // exercises with data, most recently trained first
  const recentExercises = useMemo(() => {
    const lastByEx = new Map<string, number>();
    for (const s of sets) {
      const t = s.createdAt;
      if (!lastByEx.has(s.exerciseId) || t > (lastByEx.get(s.exerciseId) ?? 0)) lastByEx.set(s.exerciseId, t);
    }
    return [...lastByEx.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [sets]);

  return (
    <div className="stack">
      <motion.div className="stat-grid" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
        <div className="glass stat glass--r20">
          <span className="num">{currentStreak(active, today)}</span>
          <span className="stat__label">STREAK</span>
        </div>
        <div className="glass stat glass--r20">
          <span className="num">{sessionsThisWeek(sessions, today)}</span>
          <span className="stat__label">SESSIONS / WK</span>
        </div>
        <div className="glass stat glass--r20">
          <span className="num" style={{ fontSize: 18 }}>{formatVolume(weekVol, unit)}</span>
          <span className="stat__label">{`VOL / ${unitLabel(unit)}`}</span>
        </div>
      </motion.div>

      <Section title="WEEKLY VOLUME // MUSCLE GROUPS">
        {weeks.some((w) => w.total > 0) ? <VolumeBars weeks={weeks} /> : <Empty text="NO VOLUME LOGGED YET" />}
      </Section>

      <Section title="CONSISTENCY // 12 WEEKS">
        <Heatmap grid={grid} />
      </Section>

      <Section title="EXERCISES // OPEN CHART">
        {recentExercises.length === 0 ? (
          <Empty text="LOG A SET TO BUILD TELEMETRY" />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {recentExercises.map((id, i) => {
              const def = getExercise(id);
              return (
                <motion.button
                  key={id}
                  className="hist-set"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04, type: 'spring', stiffness: 260, damping: 30 }}
                  onClick={() => navigate(`/progress/exercise/${id}`)}
                  aria-label={`open chart for ${def.name}`}
                >
                  <span className="hist-set__ex">{def.name}</span>
                  <span className="label" style={{ fontSize: 9 }}>{MUSCLE_LABELS[def.muscle]}</span>
                  <IconChevron size={16} />
                </motion.button>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
});

function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <motion.div className="glass glass--r28" layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
      <span className="glow-layer" />
      <div className="setting" style={{ gap: 10 }}>
        <span className="label label--pink">{title}</span>
        {children}
      </div>
    </motion.div>
  );
}

function Empty({ text }: { text: string }): JSX.Element {
  return (
    <div className="empty">
      <Monogram size={40} className="empty__glyph" />
      <span className="label" style={{ color: 'var(--text-mid)' }}>{text}</span>
    </div>
  );
}

/* ---------------- HISTORY ---------------- */

const History = memo(function History({ sessions, sets, unit }: { sessions: SessionRow[]; sets: SetRow[]; unit: 'kg' | 'lb' }): JSX.Element {
  const pushToast = useAppStore((s) => s.pushToast);
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<number | null>(null);
  const [editSet, setEditSet] = useState<SetRow | null>(null);
  const [deleteSetId, setDeleteSetId] = useState<number | null>(null);
  const [deleteSessionId, setDeleteSessionId] = useState<number | null>(null);

  const setsBySession = useMemo(() => {
    const map = new Map<number, SetRow[]>();
    for (const s of sets) {
      const arr = map.get(s.sessionId);
      if (arr) arr.push(s);
      else map.set(s.sessionId, [s]);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.index - b.index || a.createdAt - b.createdAt);
    return map;
  }, [sets]);

  const visible = sessions.slice(0, limit);

  const confirmDeleteSet = useCallback(async (): Promise<void> => {
    if (deleteSetId == null) return;
    try {
      await deleteSet(deleteSetId);
    } catch (err) {
      pushToast('STORAGE ERROR // NOT DELETED', 'error');
      console.error('[deleteSet]', err);
    } finally {
      setDeleteSetId(null);
    }
  }, [deleteSetId, pushToast]);

  const confirmDeleteSession = useCallback(async (): Promise<void> => {
    if (deleteSessionId == null) return;
    try {
      await deleteSession(deleteSessionId);
      setOpenId(null);
    } catch (err) {
      pushToast('STORAGE ERROR // NOT DELETED', 'error');
      console.error('[deleteSession]', err);
    } finally {
      setDeleteSessionId(null);
    }
  }, [deleteSessionId, pushToast]);

  if (sessions.length === 0) {
    return <Empty text="NO HISTORY // HELL AWAITS" />;
  }

  return (
    <div className="stack">
      {visible.map((session, i) => {
        const open = openId === session.id;
        const sessionSets = setsBySession.get(session.id ?? -1) ?? [];
        const accent = DAY_ACCENTS[session.splitId];
        const volume = sessionVolume(sessionSets);
        return (
          <motion.div
            key={session.id}
            className="glass glass--r28"
            layout
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30, delay: Math.min(i, 6) * 0.04 }}
          >
            <span className="glow-layer" style={{ opacity: open ? 1 : 0 }} />
            <button
              type="button"
              className="ex-card__head"
              style={{ padding: '14px 16px' }}
              aria-expanded={open}
              aria-label={`${formatDateFull(session.date)} ${SPLITS[session.splitId].name} session`}
              onClick={() => setOpenId(open ? null : (session.id ?? null))}
            >
              <span className="rcl-item__box" style={{ color: accent.hi, border: `1px solid ${accent.base}66`, borderRadius: 12, width: 44, height: 44 }} aria-hidden="true">
                <span className="num" style={{ fontSize: 13 }}>{session.splitId}</span>
              </span>
              <span className="ex-card__name-wrap">
                <span className="ex-card__name" style={{ fontSize: 17 }}>{formatDateFull(session.date)}</span>
                <span className="ex-card__meta">
                  <span className="label" style={{ fontSize: 9 }}>{`${SPLITS[session.splitId].name} · ${sessionSets.length} SETS · ${formatVolume(volume, unit)} ${unitLabel(unit)}`}</span>
                  {(session.prsHit?.length ?? 0) > 0 && <span className="chip chip--pr">{`${session.prsHit?.length} PR`}</span>}
                  {session.finishedAt == null && <span className="chip">OPEN</span>}
                </span>
              </span>
              <motion.span animate={{ rotate: open ? 0 : -90 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
                <IconChevronDown size={18} />
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  key="body"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 32 }}
                  style={{ overflow: 'hidden' }}
                >
                  <div className="hist-item__sets">
                    {session.cardio && session.cardio.length > 0 && (
                      <span className="hist-set">
                        <span className="hist-set__ex">CARDIO</span>
                        <span>{session.cardio.map((c) => `${c.type} ${c.minutes}MIN`).join(' · ')}</span>
                      </span>
                    )}
                    {sessionSets.map((s) => {
                      const def = getExercise(s.exerciseId);
                      return (
                        <span key={s.id} className="hist-set">
                          <span className="hist-set__ex">{def.name}</span>
                          <span className="num">{setSummary(s, unit)}</span>
                          {s.rpe != null && <span className="label" style={{ fontSize: 9 }}>RPE {s.rpe}</span>}
                          <button className="icon-btn" style={{ minHeight: 36, minWidth: 36 }} aria-label={`edit set`} onClick={() => setEditSet(s)}>
                            <IconPencil size={15} />
                          </button>
                          <button className="icon-btn" style={{ minHeight: 36, minWidth: 36, color: '#ff8f8f' }} aria-label={`delete set`} onClick={() => setDeleteSetId(s.id ?? null)}>
                            <IconTrash size={15} />
                          </button>
                        </span>
                      );
                    })}
                    <button className="btn btn--danger btn--full" style={{ marginTop: 4 }} onClick={() => setDeleteSessionId(session.id ?? null)}>
                      DELETE SESSION
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        );
      })}
      {limit < sessions.length && (
        <button className="btn btn--ghost btn--full" onClick={() => setLimit((l) => l + PAGE)}>
          {`LOAD MORE // ${sessions.length - limit} LEFT`}
        </button>
      )}

      {/* edit set sheet */}
      <EditSetSheet editSet={editSet} onClose={() => setEditSet(null)} unit={unit} />

      <ConfirmDialog
        open={deleteSetId != null}
        title="DELETE SET"
        message="Remove this set from history? PR moments referencing it are cleared too."
        confirmLabel="DELETE SET"
        onConfirm={() => void confirmDeleteSet()}
        onCancel={() => setDeleteSetId(null)}
      />
      <ConfirmDialog
        open={deleteSessionId != null}
        title="DELETE SESSION"
        message="Deletes the session and every set logged under it."
        confirmLabel="DELETE SESSION"
        onConfirm={() => void confirmDeleteSession()}
        onCancel={() => setDeleteSessionId(null)}
      />
    </div>
  );
});

function setSummary(s: SetRow, unit: 'kg' | 'lb'): string {
  if (s.seconds != null) return `${s.seconds}S`;
  return s.weightKg > 0 ? `${formatWeight(s.weightKg, unit)} × ${s.reps ?? 0}` : `BW × ${s.reps ?? 0}`;
}

function EditSetSheet({ editSet, onClose, unit }: { editSet: SetRow | null; onClose: () => void; unit: 'kg' | 'lb' }): JSX.Element | null {
  const pushToast = useAppStore((s) => s.pushToast);
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [rpe, setRpe] = useState(7);
  const [warmup, setWarmup] = useState(false);

  // hydrate the sheet whenever a different set is opened
  useEffect(() => {
    if (!editSet) return;
    setWeight(editSet.weightKg);
    setReps(editSet.reps ?? 0);
    setSeconds(editSet.seconds ?? 0);
    setRpe(editSet.rpe ?? 7);
    setWarmup(editSet.warmup);
  }, [editSet?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!editSet) return null;
  const def = getExercise(editSet.exerciseId);

  const save = async (): Promise<void> => {
    if (editSet.id == null) return;
    try {
      await updateSet(editSet.id, {
        weightKg: weight,
        reps: def.type === 'timed' ? undefined : reps,
        seconds: def.type === 'timed' ? seconds : undefined,
        rpe: rpe > 0 ? rpe : undefined,
        warmup,
      });
      onClose();
    } catch (err) {
      pushToast('STORAGE ERROR // NOT SAVED', 'error');
      console.error('[updateSet]', err);
    }
  };

  return (
    <Sheet open={editSet != null} title={`EDIT // ${def.name}`} onClose={onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <button className={`chip chip--wu${warmup ? ' chip--wu-on' : ''}`} onClick={() => setWarmup((w) => !w)} aria-pressed={warmup} style={{ alignSelf: 'flex-start', minHeight: 36 }}>
          WARM-UP SET
        </button>
        {def.type === 'timed' ? (
          <Stepper label="HOLD" value={seconds} onChange={setSeconds} step={5} decimals={0} suffix="S" ariaLabel="hold seconds" />
        ) : (
          <>
            <Stepper label="WEIGHT" value={weight} onChange={setWeight} mode="kg-value" unit={unit} ariaLabel="weight" />
            <Stepper label="REPS" value={reps} onChange={setReps} step={1} decimals={0} ariaLabel="reps" />
          </>
        )}
        <Stepper label="RPE" value={rpe} onChange={setRpe} step={0.5} decimals={1} max={10} suffix="RPE" ariaLabel="rpe" />
        <button className="btn btn--primary btn--full btn--lg" onClick={() => void save()}>
          SAVE SET
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- BODY ---------------- */

const BodyLog = memo(function BodyLog({ rows, unit }: { rows: BodyweightRow[]; unit: 'kg' | 'lb' }): JSX.Element {
  const pushToast = useAppStore((s) => s.pushToast);
  const [weight, setWeight] = useState(80);
  const latest = rows[0];

  const add = async (): Promise<void> => {
    try {
      await addBodyweight(todayStr(), weight);
    } catch (err) {
      pushToast('STORAGE ERROR // NOT SAVED', 'error');
      console.error('[bodyweight]', err);
    }
  };

  return (
    <div className="stack">
      <Section title={`BODYWEIGHT // LOG`}>
        <div className="stat-grid">
          <div className="glass stat glass--r20">
            <span className="num">{latest ? formatWeight(latest.weightKg, unit) : '—'}</span>
            <span className="stat__label">{`LATEST ${unitLabel(unit)}`}</span>
          </div>
          <div className="glass stat glass--r20">
            <span className="num" style={{ fontSize: 18 }}>{rows.length}</span>
            <span className="stat__label">ENTRIES</span>
          </div>
          <div className="glass stat glass--r20">
            <span className="num" style={{ fontSize: 18 }}>{latest ? formatDateShort(latest.date) : '—'}</span>
            <span className="stat__label">DATE</span>
          </div>
        </div>
        <Stepper label="TODAY" value={weight} onChange={setWeight} mode="kg-value" unit={unit} ariaLabel="bodyweight" />
        <button className="btn btn--primary btn--full" onClick={() => void add()}>
          LOG BODYWEIGHT
        </button>
      </Section>

      <Section title="LOG // RECENT">
        {rows.length === 0 ? (
          <Empty text="NO BODYWEIGHT DATA" />
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {rows.slice(0, 20).map((r) => (
              <span key={r.id} className="hist-set">
                <span className="hist-set__ex">{formatDateFull(r.date)}</span>
                <span className="num">{`${formatWeight(r.weightKg, unit)} ${unitLabel(unit)}`}</span>
                <button
                  className="icon-btn"
                  style={{ minHeight: 36, minWidth: 36, color: '#ff8f8f' }}
                  aria-label={`delete bodyweight entry for ${r.date}`}
                  onClick={() => void deleteBodyweight(r.id as number).catch(() => pushToast('STORAGE ERROR', 'error'))}
                >
                  <IconTrash size={15} />
                </button>
              </span>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
});
