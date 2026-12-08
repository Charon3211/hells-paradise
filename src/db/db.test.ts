import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { logSet, getOrCreateSession, finishSession, deleteSession, deleteSet } from '../services/session';
import type { SetRow } from '../data/types';

beforeAll(async () => {
  await db.open();
});

beforeEach(async () => {
  await Promise.all([db.sessions.clear(), db.sets.clear(), db.bodyweight.clear(), db.recovery.clear(), db.meta.clear()]);
});

describe('Dexie schema + service layer (fake-indexeddb)', () => {
  it('opens at schema v2 with all tables present', () => {
    expect(db.tables.map((t) => t.name).sort()).toEqual(['bodyweight', 'meta', 'recovery', 'sessions', 'sets']);
  });

  it('getOrCreateSession: one session per (date, split), resumed not duplicated', async () => {
    const a = await getOrCreateSession('2026-12-08', 'PSH');
    const b = await getOrCreateSession('2026-12-08', 'PSH');
    expect(b.id).toBe(a.id);
    // same date, different split = separate session (swap without corrupting)
    const c = await getOrCreateSession('2026-12-08', 'PUL');
    expect(c.id).not.toBe(a.id);
  });

  it('logSet persists immediately with denormalised date and detects PRs', async () => {
    const { set, prs } = await logSet({
      date: '2026-12-08',
      splitId: 'PSH',
      exerciseId: 'incline-press',
      index: 0,
      weightKg: 80,
      reps: 8,
      warmup: false,
    });
    expect(set.id).toBeDefined();
    expect(set.date).toBe('2026-12-08');
    expect(prs.map((p) => p.type)).toContain('weight');

    const stored = await db.sets.get(set.id as number);
    expect(stored?.weightKg).toBe(80);

    // session carries the PR log
    const session = await db.sessions.where('date').equals('2026-12-08').first();
    expect(session?.prsHit).toHaveLength(2); // weight + e1rm
  });

  it('shared exercise PRs aggregate across splits (PSH then UPR Incline Press)', async () => {
    await logSet({ date: '2026-12-01', splitId: 'PSH', exerciseId: 'incline-press', index: 0, weightKg: 80, reps: 8, warmup: false });
    const { prs } = await logSet({ date: '2026-12-04', splitId: 'UPR', exerciseId: 'incline-press', index: 0, weightKg: 85, reps: 8, warmup: false });
    expect(prs.map((p) => p.type)).toContain('weight');
    expect(prs.map((p) => p.type)).toContain('e1rm');

    const history: SetRow[] = await db.sets.where('exerciseId').equals('incline-press').toArray();
    expect(history).toHaveLength(2);
    // sessions still record which day/split each belonged to
    const sessions = await db.sessions.toArray();
    expect(sessions.map((s) => s.splitId).sort()).toEqual(['PSH', 'UPR']);
  });

  it('finishSession stamps end, computes stats, appends volume PR', async () => {
    const s = await getOrCreateSession('2026-12-08', 'LEG');
    await logSet({ date: '2026-12-08', splitId: 'LEG', exerciseId: 'hack-squat', index: 0, weightKg: 180, reps: 6, warmup: false });
    await logSet({ date: '2026-12-08', splitId: 'LEG', exerciseId: 'hack-squat', index: 1, weightKg: 180, reps: 6, warmup: false });
    const summary = await finishSession(s.id as number);
    expect(summary.setCount).toBe(2);
    expect(summary.volume).toBe(2160);
    expect(summary.volumePR).toBe(true); // first LEG session beats nothing… volume>0 with no prior = PR per rule
    const stored = await db.sessions.get(s.id as number);
    expect(stored?.finishedAt).toBeDefined();
    expect(stored?.prsHit?.some((p) => p.type === 'volume')).toBe(true);
  });

  it('deleteSet removes the row and its PR moments', async () => {
    const { set } = await logSet({ date: '2026-12-08', splitId: 'PSH', exerciseId: 'pec-deck', index: 0, weightKg: 50, reps: 12, warmup: false });
    await deleteSet(set.id as number);
    expect(await db.sets.get(set.id as number)).toBeUndefined();
    const session = await db.sessions.where('date').equals('2026-12-08').first();
    expect(session?.prsHit ?? []).toHaveLength(0);
  });

  it('deleteSession removes the session and cascades its sets', async () => {
    const s = await getOrCreateSession('2026-12-08', 'CC');
    const { set } = await logSet({ date: '2026-12-08', splitId: 'CC', exerciseId: 'plank', index: 0, weightKg: 0, seconds: 45, warmup: false });
    await deleteSession(s.id as number);
    expect(await db.sessions.get(s.id as number)).toBeUndefined();
    expect(await db.sets.get(set.id as number)).toBeUndefined();
  });

  it('recovery checklist persists per date', async () => {
    await db.recovery.put({ date: '2026-12-08', checked: ['sleep', 'water'] });
    const row = await db.recovery.get('2026-12-08');
    expect(row?.checked).toEqual(['sleep', 'water']);
  });
});
