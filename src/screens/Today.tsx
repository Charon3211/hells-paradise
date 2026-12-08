import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { DAY_ACCENTS, SPLITS, SPLIT_IDS, getExercise, splitGroups } from '../data/exercises';
import { splitForDow } from '../data/schedule';
import type { CardioEntry, PRRecord, SetRow, SplitId } from '../data/types';
import { lastPerformance } from '../logic/autofill';
import { dowOf, todayStr, formatDateFull } from '../logic/dates';
import { activeDaysThisWeek, currentStreak, sessionsThisWeek, sessionVolume, trainingDates, weeklyVolume } from '../logic/volume';
import { formatVolume } from '../logic/units';
import { getLastBackupAt } from '../logic/settings';
import { useAppStore } from '../state/useAppStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { CardioCard } from '../components/CardioCard';
import { ExerciseCard, type DraftSet } from '../components/ExerciseCard';
import { HeroCard } from '../components/HeroCard';
import { RecoveryCard } from '../components/RecoveryCard';
import { SupersetCard } from '../components/SupersetCard';
import { ConfirmDialog, Sheet } from '../components/Sheet';
import { IconSwap, IconX } from '../components/icons';
import { setWakeLockWanted } from '../effects/capabilities';
import {
  deleteSet,
  finishSession,
  getRecovery,
  logSet,
  saveCardio,
  setRecovery,
  deleteSession,
} from '../services/session';

const SELECTED_KEY = 'hp.selectedSplit';

function loadSelectedSplit(date: string): SplitId {
  try {
    const map = JSON.parse(localStorage.getItem(SELECTED_KEY) ?? '{}') as Record<string, SplitId>;
    const stored = map[date];
    if (stored && SPLIT_IDS.includes(stored)) return stored;
  } catch {
    /* fall through to schedule */
  }
  return splitForDow(dowOf(date));
}

function saveSelectedSplit(date: string, split: SplitId): void {
  try {
    const map = JSON.parse(localStorage.getItem(SELECTED_KEY) ?? '{}') as Record<string, SplitId>;
    map[date] = split;
    localStorage.setItem(SELECTED_KEY, JSON.stringify(map));
  } catch {
    /* memory-only */
  }
}

export function TodayScreen(): JSX.Element {
  const navigate = useNavigate();
  const pushToast = useAppStore((s) => s.pushToast);
  const celebrate = useAppStore((s) => s.celebrate);
  const startRest = useAppStore((s) => s.startRest);
  const settings = useSettingsStore((s) => s.settings);
  const unit = settings.unit;

  // "today" rolls over at midnight without a reload
  const [date, setDate] = useState(todayStr);
  useEffect(() => {
    const check = (): void => {
      const now = todayStr();
      setDate((d) => (d === now ? d : now));
    };
    const iv = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const [selectedSplit, setSelectedSplit] = useState<SplitId>(() => loadSelectedSplit(date));
  useEffect(() => {
    setSelectedSplit(loadSelectedSplit(date));
  }, [date]);

  const split = SPLITS[selectedSplit];
  const groups = useMemo(() => splitGroups(selectedSplit), [selectedSplit]);

  // reactive data
  const session = useLiveQuery(
    () => db.sessions.where('date').equals(date).and((s) => s.splitId === selectedSplit).first(),
    [date, selectedSplit],
  );
  const sessionId = session?.id ?? null;
  const sessionSets = useLiveQuery(
    () => (sessionId == null ? Promise.resolve<SetRow[]>([]) : db.sets.where('sessionId').equals(sessionId).toArray()),
    [sessionId],
    [] as SetRow[],
  );
  const allSessions = useLiveQuery(() => db.sessions.toArray(), [], []);
  const allSets = useLiveQuery(() => db.sets.toArray(), [], []);
  const recovery = useLiveQuery(() => getRecovery(date), [date], [] as string[]);
  const allRecovery = useLiveQuery(() => db.recovery.toArray(), [], []);

  // hero stats
  const heroStats = useMemo(() => {
    const active = new Set<string>([
      ...trainingDates(allSets ?? []),
      ...(allSessions ?? []).map((s) => s.date),
    ]);
    // fully-checked recovery days also count as active
    for (const r of allRecovery ?? []) {
      if (r.checked.length >= settings.recoveryItems.length) active.add(r.date);
    }
    const vol = weeklyVolume(allSets ?? [], 1, date)[0];
    return {
      activeDays: activeDaysThisWeek(allSessions ?? [], allSets ?? [], date),
      sessionsThisWeek: sessionsThisWeek(allSessions ?? [], date),
      streak: currentStreak(active, date),
      weekVolumeKg: vol?.total ?? 0,
    };
  }, [allSets, allSessions, allRecovery, date, settings.recoveryItems.length]);

  // wake lock while the session is live
  useEffect(() => {
    const live = sessionSets != null && sessionSets.length > 0 && session?.finishedAt == null;
    setWakeLockWanted(live);
  }, [sessionSets, session]);

  const prSetIds = useMemo(
    () => new Set((session?.prsHit ?? []).map((p) => p.setId).filter((v): v is number => v != null)),
    [session],
  );

  const handleLog = useCallback(
    async (exerciseId: string, draft: DraftSet, index: number) => {
      try {
        const { prs } = await logSet({
          date,
          splitId: selectedSplit,
          exerciseId,
          index,
          weightKg: draft.weightKg,
          reps: draft.reps,
          seconds: draft.seconds,
          rpe: draft.rpe,
          warmup: draft.warmup,
        });
        if (prs.length > 0) celebrate(prs);
        if (!draft.warmup) startRest(settings.restDefaultSeconds);
      } catch (err) {
        pushToast('STORAGE ERROR // SET NOT SAVED', 'error');
        console.error('[logSet]', err);
      }
    },
    [date, selectedSplit, celebrate, startRest, settings.restDefaultSeconds, pushToast],
  );

  const handleDeleteSet = useCallback(
    async (setId: number) => {
      try {
        await deleteSet(setId);
      } catch (err) {
        pushToast('STORAGE ERROR // SET NOT DELETED', 'error');
        console.error('[deleteSet]', err);
      }
    },
    [pushToast],
  );

  const handleLogPair = useCallback(
    async (idA: string, idB: string, a: DraftSet, b: DraftSet, index: number) => {
      try {
        const resA = await logSet({ date, splitId: selectedSplit, exerciseId: idA, index, ...a });
        const resB = await logSet({ date, splitId: selectedSplit, exerciseId: idB, index, ...b });
        const prs: PRRecord[] = [...resA.prs, ...resB.prs];
        if (prs.length > 0) celebrate(prs);
        if (!a.warmup && !b.warmup) startRest(settings.restDefaultSeconds);
      } catch (err) {
        pushToast('STORAGE ERROR // PAIR NOT SAVED', 'error');
        console.error('[logPair]', err);
      }
    },
    [date, selectedSplit, celebrate, startRest, settings.restDefaultSeconds, pushToast],
  );

  const handleDeletePair = useCallback(
    async (idA: string, idB: string, index: number) => {
      const setsA = (sessionSets ?? []).filter((s) => s.exerciseId === idA && s.index === index);
      const setsB = (sessionSets ?? []).filter((s) => s.exerciseId === idB && s.index === index);
      try {
        for (const s of [...setsA, ...setsB]) await deleteSet(s.id as number);
      } catch (err) {
        pushToast('STORAGE ERROR // PAIR NOT DELETED', 'error');
        console.error('[deletePair]', err);
      }
    },
    [sessionSets, pushToast],
  );

  const setsFor = useCallback(
    (exerciseId: string): SetRow[] => (sessionSets ?? []).filter((s) => s.exerciseId === exerciseId).sort((x, y) => x.index - y.index),
    [sessionSets],
  );
  const lastFor = useCallback(
    (exerciseId: string) => lastPerformance(exerciseId, allSets ?? [], allSessions ?? [], sessionId),
    [allSets, allSessions, sessionId],
  );

  /* ---------- swap split ---------- */
  const [swapOpen, setSwapOpen] = useState(false);

  /* ---------- finish ---------- */
  const canFinish = sessionSets != null && sessionSets.length > 0 && session?.finishedAt == null;
  const [finishOpen, setFinishOpen] = useState(false);
  const [summary, setSummary] = useState<{ durationMs: number; volume: number; setCount: number; prCount: number; volumePR: boolean } | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const onFinish = async (): Promise<void> => {
    if (sessionId == null) return;
    try {
      const result = await finishSession(sessionId);
      setSummary(result);
      setFinishOpen(true);
    } catch (err) {
      pushToast('STORAGE ERROR // FINISH FAILED', 'error');
      console.error('[finishSession]', err);
    }
  };

  const onDiscard = async (): Promise<void> => {
    if (sessionId == null) return;
    try {
      await deleteSession(sessionId);
      setDiscardOpen(false);
      pushToast('SESSION DISCARDED', 'info');
    } catch (err) {
      pushToast('STORAGE ERROR // DISCARD FAILED', 'error');
      console.error('[discard]', err);
    }
  };

  /* ---------- recovery toggle ---------- */
  const onToggleRecovery = useCallback(
    async (itemId: string) => {
      const current = recovery ?? [];
      const next = current.includes(itemId) ? current.filter((i) => i !== itemId) : [...current, itemId];
      try {
        await setRecovery(date, next);
      } catch (err) {
        pushToast('STORAGE ERROR // RECOVERY NOT SAVED', 'error');
        console.error('[recovery]', err);
      }
    },
    [recovery, date, pushToast],
  );

  /* ---------- cardio ---------- */
  const onCardioChange = useCallback(
    async (entries: CardioEntry[]) => {
      if (sessionId == null) {
        // create the session lazily so cardio-only days still log
        try {
          const s = await db.sessions.add({ date, splitId: selectedSplit, startedAt: Date.now(), cardio: entries });
          void s;
        } catch (err) {
          pushToast('STORAGE ERROR // CARDIO NOT SAVED', 'error');
          console.error('[cardio]', err);
        }
        return;
      }
      try {
        await saveCardio(sessionId, entries);
      } catch (err) {
        pushToast('STORAGE ERROR // CARDIO NOT SAVED', 'error');
        console.error('[cardio]', err);
      }
    },
    [sessionId, date, selectedSplit, pushToast],
  );

  /* ---------- a2hs + backup chips ---------- */
  const [standalone] = useState(
    () =>
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
  );
  const showA2hs = !standalone && !settings.a2hsDismissed;
  const dismissA2hs = useSettingsStore((s) => s.dismissA2hs);
  const backupAgeDays = useMemo(() => {
    const t = getLastBackupAt();
    if (t == null) return null;
    return Math.floor((Date.now() - t) / 86_400_000);
  }, []);

  const accent = DAY_ACCENTS[selectedSplit];
  const isRestDay = selectedSplit === 'RST';

  return (
    <div className="page" data-split={selectedSplit} style={{ '--day': accent.base, '--day-hi': accent.hi } as React.CSSProperties}>
      <header className="page-head">
        <div className="page-head__row">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label label--hi">{`SESSION // ${selectedSplit}`}</span>
            <h1 className="title">{split.name}</h1>
            <span className="label" style={{ color: 'var(--text-mid)' }}>{formatDateFull(date)}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button className="head-chip" onClick={() => setSwapOpen(true)} aria-label="swap today's split">
              <IconSwap size={13} />
              SWAP
            </button>
            {showA2hs && (
              <button className="head-chip head-chip--action" onClick={dismissA2hs} aria-label="dismiss add to home screen hint">
                <IconX size={12} />
                ADD TO HOME
              </button>
            )}
            {backupAgeDays != null && backupAgeDays >= 7 && (
              <button className="head-chip" onClick={() => navigate('/settings')} aria-label="backup overdue, open system settings" style={{ borderColor: 'rgba(255,45,120,0.4)' }}>
                {`BACKUP ${backupAgeDays}D`}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="page-scroll">
        <HeroCard stats={heroStats} />

        {session?.finishedAt != null && (
          <motion.div
            className="glass glass--r20"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}
            role="status"
          >
            <span className="label label--pink">SESSION COMPLETE</span>
            <span className="num" style={{ fontSize: 13, color: 'var(--text-hi)' }}>
              {formatVolume(sessionVolume(sessionSets ?? []), unit)} {unit === 'kg' ? 'KG' : 'LB'} VOL
            </span>
          </motion.div>
        )}

        {isRestDay ? (
          <RecoveryCard date={date} items={settings.recoveryItems} checked={recovery ?? []} onToggle={onToggleRecovery} />
        ) : (
          <div>
            {groups.map((group, gi) =>
              group.kind === 'single' ? (
                <ExerciseCard
                  key={group.entry.exerciseId}
                  def={getExercise(group.entry.exerciseId)}
                  number={group.number}
                  sets={setsFor(group.entry.exerciseId)}
                  last={lastFor(group.entry.exerciseId)}
                  unit={unit}
                  prSetIds={prSetIds}
                  stagger={gi}
                  onLog={(draft, index) => void handleLog(group.entry.exerciseId, draft, index)}
                  onDelete={(id) => void handleDeleteSet(id)}
                />
              ) : (
                <SupersetCard
                  key={group.key}
                  defA={getExercise(group.a.exerciseId)}
                  defB={getExercise(group.b.exerciseId)}
                  number={group.number}
                  setsA={setsFor(group.a.exerciseId)}
                  setsB={setsFor(group.b.exerciseId)}
                  lastA={lastFor(group.a.exerciseId)}
                  lastB={lastFor(group.b.exerciseId)}
                  unit={unit}
                  prSetIds={prSetIds}
                  stagger={gi}
                  onLogPair={(a, b, index) => void handleLogPair(group.a.exerciseId, group.b.exerciseId, a, b, index)}
                  onDeletePair={(index) => void handleDeletePair(group.a.exerciseId, group.b.exerciseId, index)}
                />
              ),
            )}
            {selectedSplit === 'CC' && <CardioCard entries={session?.cardio ?? []} onChange={(e) => void onCardioChange(e)} />}
          </div>
        )}

        {session?.finishedAt != null && (
          <button className="btn btn--ghost btn--full" style={{ marginTop: 8 }} onClick={() => setDiscardOpen(true)}>
            DISCARD THIS SESSION
          </button>
        )}
      </div>

      {/* finish bar: primary action in the lower thumb zone.
          Stacks above the rest timer via its live --rest-h height. */}
      {canFinish && (
        <motion.div
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: 'calc(var(--safe-bottom) + var(--tabbar-h) + var(--sp-2) + var(--kb-inset) + var(--rest-h, 0px) + 8px)',
            zIndex: 90,
          }}
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        >
          <motion.button className="btn btn--primary btn--full btn--lg" whileTap={{ scale: 0.97 }} onClick={() => void onFinish()}>
            FINISH WORKOUT
          </motion.button>
        </motion.div>
      )}

      {/* swap split sheet */}
      <Sheet open={swapOpen} title="SWAP TODAY'S SPLIT" onClose={() => setSwapOpen(false)}>
        <p className="body" style={{ marginBottom: 12 }}>
          Train a different split today — logging stays under the split you pick, history untouched.
        </p>
        <div className="stack" style={{ gap: 8 }}>
          {SPLIT_IDS.map((sid) => {
            const s = SPLITS[sid];
            const active = sid === selectedSplit;
            return (
              <button
                key={sid}
                className="rcl-item"
                style={active ? { borderColor: 'var(--hairline)', background: 'rgba(255,45,120,0.08)' } : undefined}
                onClick={() => {
                  setSelectedSplit(sid);
                  saveSelectedSplit(date, sid);
                  setSwapOpen(false);
                }}
                aria-label={`switch to ${s.name}`}
              >
                <span className="rcl-item__box" style={{ color: DAY_ACCENTS[sid].hi, border: 'none' }}>
                  <span className="num" style={{ fontSize: 15 }}>{sid}</span>
                </span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                  <span style={{ color: 'var(--text-hi)', fontWeight: 700 }}>{s.name}</span>
                  <span className="label" style={{ fontSize: 9 }}>{s.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* finish summary */}
      <Sheet open={finishOpen} title="SESSION SUMMARY" onClose={() => setFinishOpen(false)}>
        {summary && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="stat-grid">
              <div className="glass stat glass--r20">
                <span className="num">{formatDuration(summary.durationMs)}</span>
                <span className="stat__label">DURATION</span>
              </div>
              <div className="glass stat glass--r20">
                <span className="num">{formatVolume(summary.volume, unit)}</span>
                <span className="stat__label">{unit === 'kg' ? 'KG VOL' : 'LB VOL'}</span>
              </div>
              <div className="glass stat glass--r20">
                <span className="num">{summary.setCount}</span>
                <span className="stat__label">SETS</span>
              </div>
            </div>
            <div className="glass glass--r20" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between' }}>
              <span className="label label--pink">PRS HIT</span>
              <span className="num" style={{ color: 'var(--day-hi, #FF5CA0)' }}>{summary.prCount}</span>
            </div>
            {summary.volumePR && (
              <div className="glass glass--r20 glass--active" style={{ padding: '14px 16px' }}>
                <span className="label label--hi">NEW SESSION VOLUME RECORD // {formatVolume(summary.volume, unit)}</span>
              </div>
            )}
            <button className="btn btn--primary btn--full btn--lg" onClick={() => setFinishOpen(false)}>
              DISMISS
            </button>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={discardOpen}
        title="DISCARD SESSION"
        message="Deletes this session and all of its logged sets. This cannot be undone."
        confirmLabel="DELETE EVERYTHING"
        onConfirm={() => void onDiscard()}
        onCancel={() => setDiscardOpen(false)}
      />
    </div>
  );
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
