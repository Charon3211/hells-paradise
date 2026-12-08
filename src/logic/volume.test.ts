import { describe, expect, it } from 'vitest';
import {
  activeDaysThisWeek,
  currentStreak,
  heatmapGrid,
  levelForVolume,
  sessionVolume,
  sessionsThisWeek,
  setVolume,
  trainingDates,
  weeklyVolume,
} from './volume';
import { addDays, todayStr, weekStart } from './dates';
import type { SessionRow, SetRow } from '../data/types';

const TODAY = todayStr();
let sid = 1;
let time = 1;
function mkSet(over: Partial<SetRow>): SetRow {
  return {
    id: sid++,
    sessionId: 1,
    exerciseId: 'incline-press',
    date: TODAY,
    index: 0,
    weightKg: 80,
    reps: 8,
    warmup: false,
    createdAt: time++,
    ...over,
  };
}

describe('volume', () => {
  it('set volume = weight × reps; warm-ups and timed holds are zero', () => {
    expect(setVolume(mkSet({ weightKg: 80, reps: 8 }))).toBe(640);
    expect(setVolume(mkSet({ weightKg: 80, reps: 8, warmup: true }))).toBe(0);
    expect(setVolume(mkSet({ exerciseId: 'plank', weightKg: 0, seconds: 60, reps: undefined }))).toBe(0);
  });

  it('bodyweight exercises contribute added weight only', () => {
    expect(setVolume(mkSet({ exerciseId: 'dips', weightKg: 0, reps: 10 }))).toBe(0);
    expect(setVolume(mkSet({ exerciseId: 'dips', weightKg: 10, reps: 10 }))).toBe(100);
  });

  it('session volume sums its sets', () => {
    const sets = [mkSet({ weightKg: 100, reps: 5 }), mkSet({ weightKg: 100, reps: 5, index: 1 }), mkSet({ weightKg: 40, reps: 10, index: 2, warmup: true })];
    expect(sessionVolume(sets)).toBe(1000);
  });

  it('weekly volume buckets by muscle group over the trailing weeks', () => {
    const sets = [
      mkSet({ exerciseId: 'incline-press', weightKg: 100, reps: 5, date: TODAY }), // chest
      mkSet({ exerciseId: 'lat-pulldown', weightKg: 60, reps: 10, date: TODAY }), // back
      mkSet({ exerciseId: 'plank', seconds: 60, weightKg: 0, date: TODAY }), // core: 0
    ];
    const weeks = weeklyVolume(sets, 4, TODAY);
    expect(weeks).toHaveLength(4);
    const thisWeek = weeks[3];
    expect(thisWeek.weekStart).toBe(weekStart(TODAY));
    expect(thisWeek.total).toBe(1100);
    expect(thisWeek.buckets.chest).toBe(500);
    expect(thisWeek.buckets.back).toBe(600);
    expect(thisWeek.buckets.core).toBe(0);
    // older weeks empty
    expect(weeks[0].total).toBe(0);
  });

  it('sessions this week counts finished sessions in Mon..today', () => {
    const monday = weekStart(TODAY);
    const sessions: SessionRow[] = [
      { id: 1, date: monday, splitId: 'LEG', startedAt: 1, finishedAt: 2 },
      { id: 2, date: addDays(monday, 1), splitId: 'UPR', startedAt: 1, finishedAt: 2 },
      { id: 3, date: addDays(monday, 2), splitId: 'LWR', startedAt: 1 }, // unfinished
      { id: 4, date: addDays(monday, -1), splitId: 'PSH', startedAt: 1, finishedAt: 2 }, // last week
    ];
    expect(sessionsThisWeek(sessions, TODAY)).toBe(2);
  });

  it('active days this week counts distinct days with any session or set', () => {
    const monday = weekStart(TODAY);
    const sessions: SessionRow[] = [{ id: 1, date: monday, splitId: 'LEG', startedAt: 1 }];
    const sets = [mkSet({ date: addDays(monday, 1) })]; // today (or within the week)
    expect(activeDaysThisWeek(sessions, sets, TODAY)).toBe(2);
  });

  it('streak counts consecutive active days ending today (or yesterday)', () => {
    expect(currentStreak(new Set([TODAY]), TODAY)).toBe(1);
    expect(currentStreak(new Set([addDays(TODAY, -1), addDays(TODAY, -2)]), TODAY)).toBe(2);
    expect(currentStreak(new Set([addDays(TODAY, -2)]), TODAY)).toBe(0);
    expect(currentStreak(new Set([TODAY, addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -3)]), TODAY)).toBe(4);
    expect(currentStreak(new Set([addDays(TODAY, -3)]), TODAY)).toBe(0);
  });

  it('training dates count only working sets', () => {
    const dates = trainingDates([
      mkSet({ date: '2026-12-01' }),
      mkSet({ date: '2026-12-01', warmup: true, index: 1 }),
      mkSet({ date: '2026-12-02', warmup: true }),
    ]);
    expect([...dates]).toEqual(['2026-12-01']);
  });

  it('heatmap grid is 7 rows × 12 columns with future flags and levels', () => {
    const sets = [mkSet({ exerciseId: 'incline-press', weightKg: 100, reps: 5, date: TODAY })];
    const grid = heatmapGrid(sets, 12, TODAY);
    expect(grid).toHaveLength(7);
    for (const row of grid) expect(row).toHaveLength(12);
    // today's cell: row = dow with Mon=0…Sun=6, col = 11 (current week)
    const dow = (new Date(TODAY + 'T00:00:00').getDay() + 6) % 7;
    expect(grid[dow][11].level).toBeGreaterThanOrEqual(1);
    expect(grid[dow][11].future).toBe(false);
    // last column has at least one future cell (days after today)
    expect(grid.some((row) => row[11].future)).toBe(true);
  });

  it('volume levels bucket as specified', () => {
    expect(levelForVolume(0)).toBe(0);
    expect(levelForVolume(1)).toBe(1);
    expect(levelForVolume(1499)).toBe(1);
    expect(levelForVolume(1500)).toBe(2);
    expect(levelForVolume(3999)).toBe(2);
    expect(levelForVolume(4000)).toBe(3);
    expect(levelForVolume(7999)).toBe(3);
    expect(levelForVolume(8000)).toBe(4);
  });
});
