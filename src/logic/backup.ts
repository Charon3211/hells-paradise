import { db } from '../db/db';
import type { BackupFile, BodyweightRow, RecoveryRow, SessionRow, SetRow } from '../data/types';
import { EXERCISES, SPLIT_IDS } from '../data/exercises';
import { loadSettings, normalizeSettings, saveSettings, setLastBackupAt } from './settings';

/**
 * One-tap JSON backup / restore.
 * Format: { format, schemaVersion, exportedAt, data: { sessions, sets,
 * bodyweight, recovery, settings } }. Import validates EVERYTHING before a
 * single row is written — malformed or wrong-version files are rejected and
 * the database is left untouched.
 */

export const BACKUP_SCHEMA_VERSION = 1;

const SPLIT_SET = new Set<string>(SPLIT_IDS);
const EXERCISE_SET = new Set<string>(EXERCISES.map((e) => e.id));

export async function exportBackup(): Promise<BackupFile> {
  const [sessions, sets, bodyweight, recovery] = await Promise.all([
    db.sessions.toArray(),
    db.sets.toArray(),
    db.bodyweight.toArray(),
    db.recovery.toArray(),
  ]);
  return {
    format: 'hells-paradise-backup',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      sessions,
      sets,
      bodyweight,
      recovery,
      settings: loadSettings() as unknown as Record<string, unknown>,
    },
  };
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  backup?: BackupFile;
}

export function validateBackup(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'File is not a JSON object.' };
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'hells-paradise-backup') {
    return { ok: false, error: 'Not a HELL\'S PARADISE backup (missing format marker).' };
  }
  if (obj.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup schema version: ${String(obj.schemaVersion)} (expected ${BACKUP_SCHEMA_VERSION}).`,
    };
  }
  const data = obj.data;
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'Backup has no data section.' };
  const d = data as Record<string, unknown>;

  if (!Array.isArray(d.sessions)) return { ok: false, error: 'data.sessions is missing or not an array.' };
  if (!Array.isArray(d.sets)) return { ok: false, error: 'data.sets is missing or not an array.' };
  if (!Array.isArray(d.bodyweight)) return { ok: false, error: 'data.bodyweight is missing or not an array.' };
  if (!Array.isArray(d.recovery)) return { ok: false, error: 'data.recovery is missing or not an array.' };

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const s of d.sessions as unknown[]) {
    const row = s as Partial<SessionRow>;
    if (typeof row.date !== 'string' || !dateRe.test(row.date)) return { ok: false, error: 'A session has an invalid date.' };
    if (!SPLIT_SET.has(row.splitId as string)) return { ok: false, error: `A session has unknown splitId: ${String(row.splitId)}.` };
    if (typeof row.startedAt !== 'number' || !Number.isFinite(row.startedAt)) return { ok: false, error: 'A session has an invalid startedAt.' };
  }
  const sessionIds = new Set((d.sessions as SessionRow[]).map((s) => s.id));
  for (const s of d.sets as unknown[]) {
    const row = s as Partial<SetRow>;
    if (typeof row.sessionId !== 'number' || !sessionIds.has(row.sessionId)) {
      return { ok: false, error: 'A set references a session that does not exist in this backup.' };
    }
    if (!EXERCISE_SET.has(row.exerciseId as string)) return { ok: false, error: `A set has unknown exerciseId: ${String(row.exerciseId)}.` };
    if (typeof row.weightKg !== 'number' || !Number.isFinite(row.weightKg) || row.weightKg < 0) {
      return { ok: false, error: 'A set has an invalid weight.' };
    }
    if (typeof row.index !== 'number' || row.index < 0 || !Number.isInteger(row.index)) {
      return { ok: false, error: 'A set has an invalid index.' };
    }
    if (row.reps != null && (typeof row.reps !== 'number' || row.reps < 0)) return { ok: false, error: 'A set has invalid reps.' };
    if (row.seconds != null && (typeof row.seconds !== 'number' || row.seconds < 0)) return { ok: false, error: 'A set has invalid seconds.' };
    if (row.rpe != null && (typeof row.rpe !== 'number' || row.rpe < 0 || row.rpe > 10)) return { ok: false, error: 'A set has invalid RPE (0–10).' };
  }
  for (const b of d.bodyweight as unknown[]) {
    const row = b as Partial<BodyweightRow>;
    if (typeof row.date !== 'string' || !dateRe.test(row.date)) return { ok: false, error: 'A bodyweight entry has an invalid date.' };
    if (typeof row.weightKg !== 'number' || !Number.isFinite(row.weightKg) || row.weightKg <= 0) {
      return { ok: false, error: 'A bodyweight entry has an invalid weight.' };
    }
  }
  for (const r of d.recovery as unknown[]) {
    const row = r as Partial<RecoveryRow>;
    if (typeof row.date !== 'string' || !dateRe.test(row.date)) return { ok: false, error: 'A recovery day has an invalid date.' };
    if (!Array.isArray(row.checked) || row.checked.some((c) => typeof c !== 'string')) {
      return { ok: false, error: 'A recovery day has an invalid checked list.' };
    }
  }

  return {
    ok: true,
    backup: {
      format: 'hells-paradise-backup',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      data: {
        sessions: d.sessions as SessionRow[],
        sets: d.sets as SetRow[],
        bodyweight: d.bodyweight as BodyweightRow[],
        recovery: d.recovery as RecoveryRow[],
        settings: typeof d.settings === 'object' && d.settings !== null ? (d.settings as Record<string, unknown>) : {},
      },
    },
  };
}

/** Parses a backup file string and validates it. */
export function parseBackup(text: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  return validateBackup(parsed);
}

/**
 * Restores a validated backup inside ONE transaction: either everything
 * lands or nothing does. Live queries refresh automatically after commit.
 */
export async function importBackup(backup: BackupFile): Promise<{ sessions: number; sets: number }> {
  await db.transaction('rw', [db.sessions, db.sets, db.bodyweight, db.recovery], async () => {
    await db.sessions.clear();
    await db.sets.clear();
    await db.bodyweight.clear();
    await db.recovery.clear();
    // ids are preserved so set→session references stay intact
    await db.sessions.bulkAdd(backup.data.sessions);
    await db.sets.bulkAdd(backup.data.sets);
    await db.bodyweight.bulkAdd(backup.data.bodyweight);
    await db.recovery.bulkAdd(backup.data.recovery);
  });
  const settings = normalizeSettings(backup.data.settings);
  saveSettings(settings);
  window.dispatchEvent(new CustomEvent('hp-settings-imported'));
  return { sessions: backup.data.sessions.length, sets: backup.data.sets.length };
}

/** Records a successful export for the "last backup X days ago" reminder. */
export function markBackupNow(): void {
  setLastBackupAt(Date.now());
}
