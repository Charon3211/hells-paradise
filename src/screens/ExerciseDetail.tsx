import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { getExercise, MUSCLE_LABELS } from '../data/exercises';
import type { SetRow } from '../data/types';
import { computeBests, epley } from '../logic/pr';
import { formatDateShort } from '../logic/dates';
import { formatWeight, unitLabel, toDisplay } from '../logic/units';
import { useSettingsStore } from '../state/useSettingsStore';
import { LineChart, type LineSeries } from '../components/charts/LineChart';
import { IconChevron } from '../components/icons';
import { Monogram } from '../components/icons';

/**
 * Per-exercise progress detail (deep link: #/progress/exercise/:id).
 * Est-1RM + top-set lines draw themselves on load; touch scrubbing with
 * tooltip. Shared exercises aggregate across every split they appear in.
 */
export default function ExerciseDetail(): JSX.Element {
  // rendered as a manual layer (not a <Route>), so the id comes from the path
  const location = useLocation();
  const navigate = useNavigate();
  const id = useMemo(() => decodeURIComponent(location.pathname.split('/').pop() ?? ''), [location.pathname]);
  const unit = useSettingsStore((s) => s.settings.unit);

  const def = useMemo(() => {
    try {
      return getExercise(id);
    } catch {
      return null;
    }
  }, [id]);

  const sets = useLiveQuery(() => db.sets.where('exerciseId').equals(id).toArray(), [id], []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), [], []);

  const chartData = useMemo(() => {
    if (!sets || sets.length === 0) return null;
    const sessionDate = new Map<number, string>();
    for (const s of sessions ?? []) if (s.id != null) sessionDate.set(s.id, s.date);
    // group by session, ordered by date then creation
    const bySession = new Map<number, SetRow[]>();
    for (const s of sets) {
      const arr = bySession.get(s.sessionId);
      if (arr) arr.push(s);
      else bySession.set(s.sessionId, [s]);
    }
    const keys = [...bySession.keys()].sort((a, b) => {
      const da = sessionDate.get(a) ?? '';
      const dbb = sessionDate.get(b) ?? '';
      return da === dbb ? a - b : da < dbb ? -1 : 1;
    });
    const e1rm: LineSeries = { id: 'e1rm', label: 'EST 1RM', color: '#FF2D78', points: [] };
    const top: LineSeries = { id: 'top', label: 'TOP SET', color: '#8A1230', points: [] };
    for (const k of keys) {
      const sess = bySession.get(k) ?? [];
      const date = sessionDate.get(k) ?? sess[0]?.date ?? '';
      if (!date) continue;
      const workingSets = sess.filter((s) => !s.warmup);
      if (workingSets.length === 0) continue;
      let bestE = 0;
      let bestW = 0;
      for (const s of workingSets) {
        const e = def?.type === 'timed' ? 0 : epley(s.weightKg, s.reps ?? 0);
        if (e > bestE) bestE = e;
        if (s.weightKg > bestW) bestW = s.weightKg;
      }
      if (def?.type === 'timed') {
        // timed: chart the longest hold (top line only)
        top.points.push({ date, y: toDisplay(Math.max(...workingSets.map((s) => s.seconds ?? 0)), unit) });
      } else {
        e1rm.points.push({ date, y: toDisplay(bestE, unit) });
        top.points.push({ date, y: toDisplay(bestW, unit) });
      }
    }
    return { e1rm: def?.type === 'timed' ? null : e1rm, top };
  }, [sets, sessions, def?.type, unit]);

  const bests = useMemo(() => computeBests(sets ?? []), [sets]);
  const b = bests.get(id);

  if (!def) {
    return (
      <div className="page" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="empty">
          <Monogram size={48} className="empty__glyph" />
          <span className="label">UNKNOWN EXERCISE ID</span>
          <button className="btn btn--ghost" onClick={() => navigate('/progress')}>
            BACK TO PROGRESS
          </button>
        </div>
      </div>
    );
  }

  const timed = def.type === 'timed';
  const displayUnit = timed ? 'S' : unitLabel(unit);

  return (
    <div className="page" data-split="PSH">
      <header className="page-head">
        <div className="page-head__row">
          <button className="icon-btn" aria-label="back to progress" onClick={() => navigate('/progress')}>
            <IconChevron size={22} style={{ transform: 'rotate(180deg)' }} />
          </button>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
            <span className="label label--hi">{`EXERCISE // ${MUSCLE_LABELS[def.muscle]}`}</span>
            <h1 className="title" style={{ fontSize: '1.45rem' }}>{def.name}</h1>
          </div>
          <span className="chip">{timed ? 'TIMED' : def.type === 'bodyweight' ? 'BW + ADDED' : 'WEIGHT × REPS'}</span>
        </div>
      </header>

      <div className="page-scroll">
        <div className="stack">
          {/* current records */}
          <motion.div className="glass glass--r28" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
            <span className="glow-layer" />
            <div className="setting" style={{ gap: 8 }}>
              <span className="label label--pink">CURRENT RECORDS</span>
              {sets && sets.length > 0 ? (
                <div className="stack" style={{ gap: 4 }}>
                  {!timed && b?.topWeight && (
                    <Row label={`TOP WEIGHT // ${formatWeight(b.topWeight.weightKg, unit)} ${unitLabel(unit)} × ${b.topWeight.reps ?? 0}`} value={formatDateShort(b.topWeight.date)} />
                  )}
                  {!timed && b?.topE1RM && (
                    <Row label={`EST. 1RM // ${formatWeight(b.topE1RM.value, unit)} ${unitLabel(unit)}`} value={formatDateShort(b.topE1RM.set.date)} />
                  )}
                  {timed && b?.topSeconds && <Row label={`LONGEST HOLD // ${b.topSeconds.seconds ?? 0}S`} value={formatDateShort(b.topSeconds.date)} />}
                  {!timed &&
                    [...(b?.repsAtWeight.entries() ?? [])]
                      .sort((x, y) => y[0] - x[0])
                      .slice(0, 3)
                      .map(([w, rec]) => <Row key={w} label={`${rec.reps} REPS @ ${formatWeight(w, unit)} ${unitLabel(unit)}`} value={formatDateShort(rec.set.date)} />)}
                </div>
              ) : (
                <span className="label" style={{ color: 'var(--text-low)' }}>NO HISTORY YET</span>
              )}
            </div>
          </motion.div>

          {/* chart */}
          <motion.div className="glass glass--r28" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30, delay: 0.05 }}>
            <span className="glow-layer" />
            <div className="setting" style={{ gap: 8 }}>
              <span className="label label--pink">{timed ? 'LONGEST HOLD // PER SESSION' : 'EST. 1RM + TOP SET // PER SESSION'}</span>
              {chartData ? (
                <LineChart series={chartData.e1rm ? [chartData.e1rm, chartData.top] : [chartData.top]} unitLabel={displayUnit} />
              ) : (
                <div className="empty">
                  <Monogram size={40} className="empty__glyph" />
                  <span className="label" style={{ color: 'var(--text-mid)' }}>LOG A SET TO DRAW THIS</span>
                </div>
              )}
            </div>
          </motion.div>

          <span className="label" style={{ color: 'var(--text-low)', textAlign: 'center', padding: '4px 0' }}>
            {timed ? 'HOLD VALUE IN SECONDS' : `VALUES IN ${unitLabel(unit)} // STORED AS KG`}
          </span>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <span className="hist-set" style={{ minHeight: 34 }}>
      <span style={{ flex: 1, color: 'var(--text-hi)', fontSize: 12 }}>{label}</span>
      <span className="label" style={{ fontSize: 9 }}>{value}</span>
    </span>
  );
}
