import { describe, expect, it } from 'vitest';
import { EXERCISES, SPLITS, splitGroups, getExercise, SPLIT_IDS } from '../data/exercises';
import { WEEK_ORDER, splitForDow } from '../data/schedule';
import type { SplitId } from '../data/types';

/** The split lists are fixed by spec — exact names, exact order, nothing added. */
const EXPECTED: Record<SplitId, string[]> = {
  PSH: [
    'Incline Press',
    'Pec Deck',
    'High-to-Low Cable Fly',
    'Overhead Press',
    'Cable Lateral Raise',
    'Overhead Extension', // Tricep Superset A
    'Pushdown', // Tricep Superset B
  ],
  PUL: ['Lat Pulldown', 'Chest-Supported Row', 'Seated Cable Row', 'Face Pulls', 'Incline Dumbbell Curl', 'Preacher / Spider Curl'],
  LEG: ['Hack Squat', 'Romanian Deadlift', 'Seated Leg Curl', 'Hip Thrust', 'Calf Raise'],
  UPR: [
    'Incline Press',
    'Lat Pulldown',
    'Overhead Press',
    'Chest-Supported Row',
    'Cable Lateral Raise',
    'Face Pulls',
    'Hammer Curl',
    'Dips', // Tricep Superset A
    'Rope Overhead Extension', // Tricep Superset B
  ],
  LWR: ['Hack Squat', 'Romanian Deadlift', 'Seated Leg Curl', 'Hip Thrust', 'Calf Raise'],
  CC: ['Hanging Leg Raise', 'Cable Crunch', 'Vacuum', 'Plank'],
  RST: [],
};

describe('split catalog (fixed by spec)', () => {
  it.each(SPLIT_IDS)('%s renders the exact exercise list', (sid) => {
    const names = SPLITS[sid].entries.map((e) => getExercise(e.exerciseId).name);
    expect(names).toEqual(EXPECTED[sid]);
  });

  it('schedule is Mon LEG | Tue UPR | Wed LWR | Thu PSH | Fri RST | Sat PUL | Sun CC', () => {
    expect(WEEK_ORDER.map(([dow]) => dow)).toEqual(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
    expect(WEEK_ORDER.map(([, sid]) => sid)).toEqual(['LEG', 'UPR', 'LWR', 'PSH', 'RST', 'PUL', 'CC']);
    expect(splitForDow(1)).toBe('LEG');
    expect(splitForDow(2)).toBe('UPR');
    expect(splitForDow(3)).toBe('LWR');
    expect(splitForDow(4)).toBe('PSH');
    expect(splitForDow(5)).toBe('RST');
    expect(splitForDow(6)).toBe('PUL');
    expect(splitForDow(0)).toBe('CC');
  });

  it('shared exercises reuse one exerciseId across splits', () => {
    const id = (sid: SplitId, i: number): string => SPLITS[sid].entries[i].exerciseId;
    // Incline Press: PSH #1 == UPR #1
    expect(id('PSH', 0)).toBe(id('UPR', 0));
    // Lat Pulldown: PUL #1 == UPR #2
    expect(id('PUL', 0)).toBe(id('UPR', 1));
    // Overhead Press: PSH #4 == UPR #3
    expect(id('PSH', 3)).toBe(id('UPR', 2));
    // Chest-Supported Row: PUL #2 == UPR #4
    expect(id('PUL', 1)).toBe(id('UPR', 3));
    // Cable Lateral Raise: PSH #5 == UPR #5
    expect(id('PSH', 4)).toBe(id('UPR', 4));
    // Face Pulls: PUL #4 == UPR #6
    expect(id('PUL', 3)).toBe(id('UPR', 5));
    // full LEG == LWR
    expect(SPLITS.LEG.entries.map((e) => e.exerciseId)).toEqual(SPLITS.LWR.entries.map((e) => e.exerciseId));
  });

  it('distinct exercises never share an id, every entry resolves', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const sid of SPLIT_IDS) {
      for (const e of SPLITS[sid].entries) {
        expect(() => getExercise(e.exerciseId)).not.toThrow();
      }
    }
  });

  it('exercise types: timed holds and bodyweight movements', () => {
    expect(getExercise('plank').type).toBe('timed');
    expect(getExercise('vacuum').type).toBe('timed');
    expect(getExercise('dips').type).toBe('bodyweight');
    expect(getExercise('hanging-leg-raise').type).toBe('bodyweight');
    expect(getExercise('incline-press').type).toBe('weight-reps');
  });

  it('supersets pair as A/B with a shared key', () => {
    const psh = splitGroups('PSH');
    const sup = psh.find((g) => g.kind === 'superset');
    expect(sup).toBeDefined();
    if (sup && sup.kind === 'superset') {
      expect(getExercise(sup.a.exerciseId).name).toBe('Overhead Extension');
      expect(getExercise(sup.b.exerciseId).name).toBe('Pushdown');
      expect(sup.number).toBe(6);
    }
    const upr = splitGroups('UPR');
    const sup2 = upr.find((g) => g.kind === 'superset');
    expect(sup2).toBeDefined();
    if (sup2 && sup2.kind === 'superset') {
      expect(getExercise(sup2.a.exerciseId).name).toBe('Dips');
      expect(getExercise(sup2.b.exerciseId).name).toBe('Rope Overhead Extension');
      expect(sup2.number).toBe(8);
    }
    // numbered groups: PSH has 6, UPR has 8, CC has 4
    expect(splitGroups('PSH').length).toBe(6);
    expect(splitGroups('UPR').length).toBe(8);
    expect(splitGroups('CC').length).toBe(4);
    expect(splitGroups('RST').length).toBe(0);
  });
});
