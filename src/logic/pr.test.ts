import { describe, expect, it } from 'vitest';
import { computeBests, detectSetPRs, epley, sessionVolumePR } from './pr';
import type { SetRow } from '../data/types';

let sid = 1;
let time = 1_000;
function mk(over: Partial<SetRow>): SetRow {
  return {
    id: sid++,
    sessionId: 1,
    exerciseId: 'incline-press',
    date: '2026-12-01',
    index: 0,
    weightKg: 80,
    reps: 8,
    warmup: false,
    createdAt: time += 1000,
    ...over,
  };
}

describe('epley 1RM', () => {
  it('matches the formula', () => {
    expect(epley(100, 1)).toBeCloseTo(103.33, 2);
    expect(epley(100, 8)).toBeCloseTo(126.67, 2);
    expect(epley(80, 12)).toBeCloseTo(112, 1);
  });
  it('zero for zero weight or zero reps', () => {
    expect(epley(0, 8)).toBe(0);
    expect(epley(100, 0)).toBe(0);
  });
});

describe('PR detection', () => {
  it('first-ever set is a weight + e1rm PR', () => {
    const first = mk({});
    const prs = detectSetPRs(first, []);
    const types = prs.map((p) => p.type);
    expect(types).toContain('weight');
    expect(types).toContain('e1rm');
    expect(types).not.toContain('rep'); // rep PR only when the weight was seen before
  });

  it('weight PR only when heavier, not when equal', () => {
    const prior = [mk({ weightKg: 80, reps: 8 })];
    const equal = detectSetPRs(mk({ weightKg: 80, reps: 8, index: 1 }), prior);
    expect(equal.map((p) => p.type)).not.toContain('weight');

    const heavier = detectSetPRs(mk({ weightKg: 82.5, reps: 8, index: 1 }), prior);
    expect(heavier.map((p) => p.type)).toContain('weight');
    expect(heavier.map((p) => p.type)).toContain('e1rm');
  });

  it('rep PR at an exact previously-lifted weight only', () => {
    const prior = [mk({ weightKg: 80, reps: 8 })];
    // more reps at the same weight
    const more = detectSetPRs(mk({ weightKg: 80, reps: 10, index: 1 }), prior);
    expect(more.map((p) => p.type)).toContain('rep');
    // same reps at a new, higher weight: weight/e1rm PR but no rep PR
    const newWeight = detectSetPRs(mk({ weightKg: 85, reps: 8, index: 1 }), prior);
    expect(newWeight.map((p) => p.type)).not.toContain('rep');
    // fewer reps at the same weight: nothing
    const fewer = detectSetPRs(mk({ weightKg: 80, reps: 6, index: 1 }), prior);
    expect(fewer).toHaveLength(0);
  });

  it('warm-up sets never earn PRs', () => {
    const prior = [mk({ weightKg: 80, reps: 8 })];
    const wu = detectSetPRs(mk({ weightKg: 200, reps: 8, warmup: true, index: 1 }), prior);
    expect(wu).toHaveLength(0);
  });

  it('timed exercises track the longest hold', () => {
    const prior = [mk({ exerciseId: 'plank', seconds: 45, reps: undefined, weightKg: 0 })];
    const longer = detectSetPRs(mk({ exerciseId: 'plank', seconds: 60, weightKg: 0, index: 1 }), prior);
    expect(longer.map((p) => p.type)).toEqual(['duration']);
    const equal = detectSetPRs(mk({ exerciseId: 'plank', seconds: 45, weightKg: 0, index: 2 }), prior);
    expect(equal).toHaveLength(0);
  });

  it('bodyweight PRs ride on added weight', () => {
    const prior = [mk({ exerciseId: 'dips', weightKg: 0, reps: 10 })];
    const added = detectSetPRs(mk({ exerciseId: 'dips', weightKg: 10, reps: 10, index: 1 }), prior);
    expect(added.map((p) => p.type)).toContain('weight');
    const sameWeightMoreReps = detectSetPRs(mk({ exerciseId: 'dips', weightKg: 0, reps: 12, index: 2 }), prior);
    expect(sameWeightMoreReps.map((p) => p.type)).toContain('rep');
  });

  it('PRs aggregate across splits for a shared exerciseId', () => {
    // history: Hack Squat trained under LEG…
    const legHistory = [mk({ exerciseId: 'hack-squat', weightKg: 180, reps: 6, sessionId: 10, date: '2026-11-30' })];
    // …now logging under LWR: same exerciseId → PRs still aggregate
    const lwrSet = mk({ exerciseId: 'hack-squat', weightKg: 190, reps: 6, sessionId: 11, date: '2026-12-07', index: 0 });
    const prs = detectSetPRs(lwrSet, legHistory);
    expect(prs.map((p) => p.type)).toContain('weight');

    const bests = computeBests([...legHistory, lwrSet]);
    expect(bests.get('hack-squat')?.topWeight?.weightKg).toBe(190);
  });

  it('computeBests ignores warm-ups and keeps the best', () => {
    const sets = [
      mk({ weightKg: 40, reps: 10, warmup: true }),
      mk({ weightKg: 100, reps: 5 }),
      mk({ weightKg: 90, reps: 8, index: 1 }),
      mk({ weightKg: 100, reps: 3, index: 2 }),
    ];
    const b = computeBests(sets).get('incline-press');
    expect(b?.topWeight?.weightKg).toBe(100);
    // epley(100,5) = 116.67 > epley(90,8) = 114 — the true max
    expect(b?.topE1RM?.value).toBeCloseTo(epley(100, 5), 2);
    expect(b?.repsAtWeight.get(100)?.reps).toBe(5);
    expect(b?.repsAtWeight.get(90)?.reps).toBe(8);
  });
});

describe('session volume PR', () => {
  it('compares only against prior volumes of the same split', () => {
    expect(sessionVolumePR(10_000, [8_000]).isPR).toBe(true);
    expect(sessionVolumePR(10_000, [12_000]).isPR).toBe(false);
    expect(sessionVolumePR(7_999, [8_000]).isPR).toBe(false);
    expect(sessionVolumePR(0, []).isPR).toBe(false); // empty session is never a PR
    expect(sessionVolumePR(1, []).isPR).toBe(true);
  });
});
