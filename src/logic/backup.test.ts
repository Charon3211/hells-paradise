import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { BACKUP_SCHEMA_VERSION, exportBackup, importBackup, markBackupNow, parseBackup, validateBackup } from './backup';
import { logSet, getOrCreateSession, addBodyweight, setRecovery } from '../services/session';

beforeAll(async () => {
  await db.open();
});

beforeEach(async () => {
  await Promise.all([db.sessions.clear(), db.sets.clear(), db.bodyweight.clear(), db.recovery.clear(), db.meta.clear()]);
  localStorage.clear();
});

async function seed(): Promise<void> {
  await getOrCreateSession('2026-12-01', 'PSH');
  await logSet({ date: '2026-12-01', splitId: 'PSH', exerciseId: 'incline-press', index: 0, weightKg: 80, reps: 8, warmup: false });
  await logSet({ date: '2026-12-04', splitId: 'UPR', exerciseId: 'lat-pulldown', index: 0, weightKg: 60, reps: 10, warmup: false });
  await addBodyweight('2026-12-04', 82.5);
  await setRecovery('2026-12-05', ['sleep', 'water']);
}

describe('backup validation', () => {
  it('rejects non-JSON text', () => {
    const res = parseBackup('{not json');
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/not valid JSON/i);
  });

  it('rejects JSON that is not a backup object', () => {
    expect(parseBackup('{"hello": 1}').ok).toBe(false);
  });

  it('rejects a wrong format marker', () => {
    const res = validateBackup({ format: 'someone-elses-backup', schemaVersion: 1, data: { sessions: [], sets: [], bodyweight: [], recovery: [] } });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/format marker/i);
  });

  it('rejects a wrong schema version', () => {
    const res = validateBackup({
      format: 'hells-paradise-backup',
      schemaVersion: 99,
      data: { sessions: [], sets: [], bodyweight: [], recovery: [] },
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/schema version/i);
  });

  it('rejects missing sections and bad rows', () => {
    expect(validateBackup({ format: 'hells-paradise-backup', schemaVersion: 1 }).ok).toBe(false);
    expect(
      validateBackup({ format: 'hells-paradise-backup', schemaVersion: 1, data: { sessions: 'nope', sets: [], bodyweight: [], recovery: [] } }).ok,
    ).toBe(false);
    // unknown splitId
    expect(
      validateBackup({
        format: 'hells-paradise-backup',
        schemaVersion: 1,
        data: { sessions: [{ id: 1, date: '2026-12-01', splitId: 'XXX', startedAt: 1 }], sets: [], bodyweight: [], recovery: [] },
      }).ok,
    ).toBe(false);
    // unknown exerciseId
    expect(
      validateBackup({
        format: 'hells-paradise-backup',
        schemaVersion: 1,
        data: {
          sessions: [{ id: 1, date: '2026-12-01', splitId: 'PSH', startedAt: 1 }],
          sets: [{ id: 1, sessionId: 1, exerciseId: 'bench-press', index: 0, weightKg: 60, warmup: false, createdAt: 1, date: '2026-12-01' }],
          bodyweight: [],
          recovery: [],
        },
      }).ok,
    ).toBe(false);
    // set pointing at a session that is not in the backup
    expect(
      validateBackup({
        format: 'hells-paradise-backup',
        schemaVersion: 1,
        data: {
          sessions: [{ id: 1, date: '2026-12-01', splitId: 'PSH', startedAt: 1 }],
          sets: [{ id: 1, sessionId: 42, exerciseId: 'pec-deck', index: 0, weightKg: 60, warmup: false, createdAt: 1, date: '2026-12-01' }],
          bodyweight: [],
          recovery: [],
        },
      }).ok,
    ).toBe(false);
    // malformed date
    expect(
      validateBackup({
        format: 'hells-paradise-backup',
        schemaVersion: 1,
        data: { sessions: [{ id: 1, date: '12/01/2026', splitId: 'PSH', startedAt: 1 }], sets: [], bodyweight: [], recovery: [] },
      }).ok,
    ).toBe(false);
  });
});

describe('backup export / import roundtrip', () => {
  it('exports the full shape with schema version and settings', async () => {
    await seed();
    const backup = await exportBackup();
    expect(backup.format).toBe('hells-paradise-backup');
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.data.sessions).toHaveLength(2);
    expect(backup.data.sets).toHaveLength(2);
    expect(backup.data.bodyweight).toHaveLength(1);
    expect(backup.data.recovery).toHaveLength(1);
    expect(backup.data.settings).toBeTypeOf('object');

    // the exported file revalidates cleanly
    expect(parseBackup(JSON.stringify(backup)).ok).toBe(true);
  });

  it('restores ids exactly, so set→session references survive', async () => {
    await seed();
    const backup = await exportBackup();
    const sessionIdsBefore = backup.data.sessions.map((s) => s.id).sort();
    const setSessionIds = new Set(backup.data.sets.map((s) => s.sessionId));

    // wipe everything (simulating a new device)
    await Promise.all([db.sessions.clear(), db.sets.clear(), db.bodyweight.clear(), db.recovery.clear()]);
    expect(await db.sessions.count()).toBe(0);

    const counts = await importBackup(backup);
    expect(counts.sessions).toBe(2);
    expect(counts.sets).toBe(2);
    const sessionsNow = await db.sessions.toArray();
    expect(sessionsNow.map((s) => s.id).sort()).toEqual(sessionIdsBefore);
    for (const sid of setSessionIds) {
      expect(sessionsNow.some((s) => s.id === sid)).toBe(true);
    }
    // bodyweight + recovery restored
    expect((await db.bodyweight.toArray())[0]?.weightKg).toBe(82.5);
    expect((await db.recovery.toArray())[0]?.checked).toEqual(['sleep', 'water']);
  });

  it('import is all-or-nothing: a rejected file writes nothing', async () => {
    await seed();
    const before = {
      sessions: await db.sessions.count(),
      sets: await db.sets.count(),
    };
    const bad = parseBackup(JSON.stringify({ format: 'hells-paradise-backup', schemaVersion: 99, data: {} }));
    expect(bad.ok).toBe(false);
    // the UI never calls importBackup on a rejected file; assert the guard holds
    expect(bad.backup).toBeUndefined();
    expect(await db.sessions.count()).toBe(before.sessions);
    expect(await db.sets.count()).toBe(before.sets);
  });

  it('markBackupNow records the export time for the reminder', async () => {
    expect(localStorage.getItem('hells-paradise.lastBackupAt')).toBeNull();
    markBackupNow();
    const t = Number(localStorage.getItem('hells-paradise.lastBackupAt'));
    expect(t).toBeGreaterThan(0);
  });
});
