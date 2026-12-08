import { bucketOf, getExercise } from '../data/exercises';
import type { SessionRow, SetRow, VolumeBucket } from '../data/types';
import { addDays, daysBetween, todayStr, weekStart } from './dates';

/**
 * Volume + consistency math.
 * - Warm-up sets never count toward volume.
 * - Timed holds carry no volume.
 * - Bodyweight exercises contribute their ADDED weight only (kept honest and
 *   stable regardless of bodyweight-log changes; bodyweight reps still earn
 *   weight/rep/e1RM records via the PR engine).
 */

export function setVolume(set: SetRow): number {
  if (set.warmup) return 0;
  const type = getExercise(set.exerciseId).type;
  if (type === 'timed') return 0;
  return set.weightKg * (set.reps ?? 0);
}

export function sessionVolume(sets: SetRow[]): number {
  return sets.reduce((acc, s) => acc + setVolume(s), 0);
}

export interface WeekVolume {
  weekStart: string;
  buckets: Record<VolumeBucket, number>;
  total: number;
}

function emptyBuckets(): Record<VolumeBucket, number> {
  return { chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0 };
}

/** Volume per muscle bucket for each of the trailing `weeks` (oldest first). */
export function weeklyVolume(sets: SetRow[], weeks: number, today = todayStr()): WeekVolume[] {
  const thisWeek = weekStart(today);
  const result: WeekVolume[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i);
    result.push({ weekStart: ws, buckets: emptyBuckets(), total: 0 });
  }
  const index = new Map<string, WeekVolume>();
  for (const w of result) index.set(w.weekStart, w);
  for (const set of sets) {
    const w = index.get(weekStart(set.date));
    if (!w) continue;
    const v = setVolume(set);
    if (v <= 0) continue;
    const bucket = bucketOf(getExercise(set.exerciseId).muscle);
    w.buckets[bucket] += v;
    w.total += v;
  }
  return result;
}

export function sessionsThisWeek(sessions: SessionRow[], today = todayStr()): number {
  const ws = weekStart(today);
  return sessions.filter((s) => s.finishedAt != null && s.date >= ws && s.date <= today).length;
}

/** Distinct active days in the current week (any logged set, finished or not). */
export function activeDaysThisWeek(sessions: SessionRow[], sets: SetRow[], today = todayStr()): number {
  const ws = weekStart(today);
  const days = new Set<string>();
  for (const s of sessions) {
    if (s.date >= ws && s.date <= today) days.add(s.date);
  }
  for (const set of sets) {
    if (set.date >= ws && set.date <= today) days.add(set.date);
  }
  return days.size;
}

/**
 * Current streak: consecutive days with activity ending today (or yesterday,
 * so an unfinished today doesn't zero an otherwise intact streak).
 * A day is active if it has any working set or a fully-checked recovery day.
 */
export function currentStreak(activeDates: Set<string>, today = todayStr()): number {
  let streak = 0;
  let cursor = today;
  if (!activeDates.has(cursor)) {
    const yesterday = addDays(today, -1);
    if (!activeDates.has(yesterday)) return 0;
    cursor = yesterday;
  }
  while (activeDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Dates with ≥1 working set. */
export function trainingDates(sets: SetRow[]): Set<string> {
  const out = new Set<string>();
  for (const s of sets) {
    if (!s.warmup) out.add(s.date);
  }
  return out;
}

/**
 * 12-week consistency grid: rows = 7 days (Mon..Sun), cols = weeks (oldest →
 * newest, last col is the current week). Value is volume that day.
 */
export interface HeatmapCell {
  date: string;
  volume: number;
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
}

export function heatmapGrid(sets: SetRow[], weeks = 12, today = todayStr()): HeatmapCell[][] {
  const volByDate = new Map<string, number>();
  const anyByDate = new Set<string>();
  for (const s of sets) {
    anyByDate.add(s.date);
    volByDate.set(s.date, (volByDate.get(s.date) ?? 0) + setVolume(s));
  }
  const thisMonday = weekStart(today);
  const firstMonday = addDays(thisMonday, -7 * (weeks - 1));
  const grid: HeatmapCell[][] = [];
  for (let d = 0; d < 7; d++) {
    const row: HeatmapCell[] = [];
    for (let w = 0; w < weeks; w++) {
      const date = addDays(firstMonday, w * 7 + d);
      const volume = volByDate.get(date) ?? 0;
      // any activity (even a warm-up) shows as level 1; volume upgrades it
      const level = volume > 0 ? levelForVolume(volume) : anyByDate.has(date) ? 1 : 0;
      row.push({ date, volume, level, future: daysBetween(today, date) > 0 });
    }
    grid.push(row);
  }
  return grid;
}

/** Intensity levels for the heatmap (0 = rest, 4 = hero day). */
export function levelForVolume(volume: number): 0 | 1 | 2 | 3 | 4 {
  if (volume <= 0) return 0;
  if (volume < 1500) return 1;
  if (volume < 4000) return 2;
  if (volume < 8000) return 3;
  return 4;
}

export interface SessionStats {
  volume: number;
  setCount: number;
  workingSetCount: number;
  prCount: number;
}

export function sessionStats(sets: SetRow[], prCount = 0): SessionStats {
  return {
    volume: sessionVolume(sets),
    setCount: sets.length,
    workingSetCount: sets.filter((s) => !s.warmup).length,
    prCount,
  };
}
