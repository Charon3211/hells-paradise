import { getExercise } from '../data/exercises';
import type { PRRecord, PRType, SetRow } from '../data/types';

/**
 * PR engine. All records derive from the raw set history, so the board stays
 * correct after edits/deletes; `prsHit` on a session is only a log of moments.
 *
 * Records tracked per exerciseId (shared across splits/days):
 *  - weight:  heaviest working-set weight
 *  - e1rm:    best estimated 1RM (Epley)
 *  - rep:     most reps at an exact previously-lifted weight
 *  - duration: longest timed hold (seconds) for timed exercises
 *  - volume:  heaviest total working volume in one session (per split)
 */

export function epley(weightKg: number, reps: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  return weightKg * (1 + reps / 30);
}

export interface ExerciseBests {
  topWeight: SetRow | null;
  topE1RM: { value: number; set: SetRow } | null;
  topSeconds: SetRow | null;
  /** best reps at an exact weight (kg key) */
  repsAtWeight: Map<number, { reps: number; set: SetRow }>;
}

export function emptyBests(): ExerciseBests {
  return { topWeight: null, topE1RM: null, topSeconds: null, repsAtWeight: new Map() };
}

const working = (s: SetRow): boolean => !s.warmup;

/** Computes current records per exercise from all sets (warm-ups excluded). */
export function computeBests(sets: SetRow[]): Map<string, ExerciseBests> {
  const bests = new Map<string, ExerciseBests>();
  for (const set of sets) {
    if (!working(set)) continue;
    let b = bests.get(set.exerciseId);
    if (!b) {
      b = emptyBests();
      bests.set(set.exerciseId, b);
    }
    const type = getExercise(set.exerciseId).type;
    if (type !== 'timed') {
      if (!b.topWeight || set.weightKg > b.topWeight.weightKg) b.topWeight = set;
      const e = epley(set.weightKg, set.reps ?? 0);
      if (!b.topE1RM || e > b.topE1RM.value) b.topE1RM = { value: e, set };
      const prior = b.repsAtWeight.get(set.weightKg);
      if (!prior || (set.reps ?? 0) > prior.reps) b.repsAtWeight.set(set.weightKg, { reps: set.reps ?? 0, set });
    } else {
      if (!b.topSeconds || (set.seconds ?? 0) > (b.topSeconds.seconds ?? 0)) b.topSeconds = set;
    }
  }
  return bests;
}

/** Detects which PRs a just-logged set broke (vs. history BEFORE this set). */
export function detectSetPRs(newSet: SetRow, priorSetsForExercise: SetRow[]): PRRecord[] {
  if (newSet.warmup) return [];
  const prior = priorSetsForExercise.filter(working);
  const priorBests = computeBests(prior);
  const b = priorBests.get(newSet.exerciseId) ?? emptyBests();
  const type = getExercise(newSet.exerciseId).type;
  const out: PRRecord[] = [];
  const rec = (t: PRType, value: number, extra: Partial<PRRecord>): void => {
    out.push({ type: t, value, exerciseId: newSet.exerciseId, date: newSet.date, setId: newSet.id, ...extra });
  };

  if (type !== 'timed') {
    const reps = newSet.reps ?? 0;
    if (reps > 0) {
      if (!b.topWeight || newSet.weightKg > b.topWeight.weightKg) {
        rec('weight', newSet.weightKg, { reps, weightKg: newSet.weightKg });
      }
      const e = epley(newSet.weightKg, reps);
      if (e > 0 && (!b.topE1RM || e > b.topE1RM.value)) {
        rec('e1rm', Math.round(e * 10) / 10, { reps, weightKg: newSet.weightKg });
      }
      const atWeight = b.repsAtWeight.get(newSet.weightKg);
      if (atWeight && reps > atWeight.reps) {
        rec('rep', reps, { reps, weightKg: newSet.weightKg });
      }
    }
  } else {
    const secs = newSet.seconds ?? 0;
    if (secs > 0 && (!b.topSeconds || secs > (b.topSeconds.seconds ?? 0))) {
      rec('duration', secs, { seconds: secs });
    }
  }
  return out;
}

/** Session-volume PR: compares one session's working volume against the
 *  volumes of prior finished sessions of the SAME split (cross-split totals
 *  are not comparable). */
export function sessionVolumePR(volume: number, priorVolumesSameSplit: number[]): { isPR: boolean; priorBest: number } {
  let priorBest = 0;
  for (const v of priorVolumesSameSplit) if (v > priorBest) priorBest = v;
  return { isPR: volume > priorBest && volume > 0, priorBest };
}

export const PR_LABELS: Record<PRType, string> = {
  weight: 'TOP WEIGHT',
  e1rm: 'EST. 1RM',
  rep: 'REP RECORD',
  duration: 'LONGEST HOLD',
  volume: 'SESSION VOLUME',
};
