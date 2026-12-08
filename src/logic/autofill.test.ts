import { describe, expect, it } from 'vitest';
import { ghostSet, lastPerformance } from './autofill';
import type { SessionRow, SetRow } from '../data/types';

let sid = 1;
function mkSet(over: Partial<SetRow>): SetRow {
  return {
    id: sid++,
    sessionId: 1,
    exerciseId: 'incline-press',
    date: '2026-12-01',
    index: 0,
    weightKg: 80,
    reps: 8,
    warmup: false,
    createdAt: 1000,
    ...over,
  };
}

function mkSession(over: Partial<SessionRow>): SessionRow {
  return { id: sid++, date: '2026-12-01', splitId: 'PSH', startedAt: 1000, ...over };
}

describe('autofill / ghost', () => {
  it('finds the most recent previous session for the exercise', () => {
    const sessions = [
      mkSession({ id: 1, date: '2026-12-01', splitId: 'PSH', startedAt: 1000 }),
      mkSession({ id: 2, date: '2026-12-04', splitId: 'UPR', startedAt: 2000 }),
    ];
    const sets = [
      mkSet({ sessionId: 1, index: 0, weightKg: 70, reps: 8 }),
      mkSet({ sessionId: 2, index: 0, weightKg: 80, reps: 8 }),
      mkSet({ sessionId: 2, index: 1, weightKg: 80, reps: 7 }),
    ];
    const last = lastPerformance('incline-press', sets, sessions, null);
    expect(last?.date).toBe('2026-12-04');
    expect(last?.sets).toHaveLength(2);
  });

  it('tie-breaks same-date sessions by startedAt', () => {
    const sessions = [
      mkSession({ id: 1, date: '2026-12-04', splitId: 'PSH', startedAt: 1000 }),
      mkSession({ id: 2, date: '2026-12-04', splitId: 'PSH', startedAt: 5000 }),
    ];
    const sets = [
      mkSet({ sessionId: 1, index: 0, weightKg: 70, reps: 8 }),
      mkSet({ sessionId: 2, index: 0, weightKg: 80, reps: 8 }),
    ];
    const last = lastPerformance('incline-press', sets, sessions, null);
    expect(last?.sets[0].weightKg).toBe(80);
  });

  it('excludes the current session', () => {
    const sessions = [mkSession({ id: 1, date: '2026-12-04', startedAt: 2000 })];
    const sets = [mkSet({ sessionId: 1, index: 0, weightKg: 80, reps: 8 })];
    expect(lastPerformance('incline-press', sets, sessions, 1)).toBeNull();
  });

  it('ghost for set N is the same-index set; beyond the count repeats the last', () => {
    const last = { date: '2026-12-04', sets: [
      mkSet({ index: 0, weightKg: 80, reps: 8 }),
      mkSet({ index: 1, weightKg: 80, reps: 7 }),
      mkSet({ index: 2, weightKg: 82.5, reps: 6 }),
    ] };
    expect(ghostSet(last, 0)?.weightKg).toBe(80);
    expect(ghostSet(last, 2)?.weightKg).toBe(82.5);
    expect(ghostSet(last, 3)?.weightKg).toBe(82.5); // repeat last
    expect(ghostSet(null, 0)).toBeNull();
  });

  it('ignores other exercises', () => {
    const sessions = [mkSession({ id: 1 })];
    const sets = [mkSet({ exerciseId: 'pec-deck', index: 0 })];
    expect(lastPerformance('incline-press', sets, sessions, null)).toBeNull();
  });
});
