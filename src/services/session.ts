import { db } from '../db/db';
import type { CardioEntry, PRRecord, SessionRow, SetRow, SplitId } from '../data/types';
import { detectSetPRs, sessionVolumePR } from '../logic/pr';
import { sessionVolume } from '../logic/volume';
import { requestPersistentStorage } from '../effects/capabilities';
import { todayStr } from '../logic/dates';

/**
 * Session service — every write path for workouts. The UI calls these and
 * toasts on rejection; nothing here swallows storage errors.
 *
 * Logging strategy (iOS safety): each set is persisted to IndexedDB the
 * moment it is checked — an app kill mid-workout loses nothing, and an
 * unfinished session resumes automatically on reopen.
 */

export async function getOrCreateSession(date: string, splitId: SplitId): Promise<SessionRow> {
  const existing = await db.sessions.where('date').equals(date).and((s) => s.splitId === splitId).first();
  if (existing) return existing;
  const session: SessionRow = { date, splitId, startedAt: Date.now(), prsHit: [] };
  const id = await db.sessions.add(session);
  return { ...session, id };
}

export interface LogSetParams {
  date: string;
  splitId: SplitId;
  exerciseId: string;
  index: number;
  weightKg: number;
  reps?: number;
  seconds?: number;
  rpe?: number;
  warmup: boolean;
}

/** Logs one set, detects PRs, returns the stored row + PR list. */
export async function logSet(params: LogSetParams): Promise<{ set: SetRow; prs: PRRecord[] }> {
  const session = await getOrCreateSession(params.date, params.splitId);
  if (session.id == null) throw new Error('Session has no id');

  const priorSets = await db.sets.where('exerciseId').equals(params.exerciseId).toArray();

  const set: SetRow = {
    sessionId: session.id,
    exerciseId: params.exerciseId,
    date: params.date,
    index: params.index,
    weightKg: params.weightKg,
    reps: params.reps,
    seconds: params.seconds,
    rpe: params.rpe,
    warmup: params.warmup,
    createdAt: Date.now(),
  };
  const id = await db.sets.add(set);
  const stored: SetRow = { ...set, id };

  const prs = detectSetPRs(stored, priorSets);
  if (prs.length > 0) {
    await db.sessions.update(session.id, { prsHit: [...(session.prsHit ?? []), ...prs] });
  }
  return { set: stored, prs };
}

/** Edits an existing set (history screens). */
export async function updateSet(setId: number, patch: Partial<Omit<SetRow, 'id' | 'sessionId' | 'exerciseId'>>): Promise<void> {
  await db.sets.update(setId, patch);
}

export async function deleteSet(setId: number): Promise<void> {
  const set = await db.sets.get(setId);
  await db.sets.delete(setId);
  if (!set) return;
  // drop PR moments that pointed at the removed set
  const session = await db.sessions.get(set.sessionId);
  if (session?.id != null && session.prsHit?.length) {
    const kept = session.prsHit.filter((pr) => pr.setId !== setId);
    if (kept.length !== session.prsHit.length) {
      await db.sessions.update(session.id, { prsHit: kept });
    }
  }
}

export interface FinishSummary {
  durationMs: number;
  volume: number;
  setCount: number;
  prCount: number;
  volumePR: boolean;
}

/** Finishes the session: stamps the end, checks the session-volume PR. */
export async function finishSession(sessionId: number): Promise<FinishSummary> {
  const session = await db.sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);
  const sets = await db.sets.where('sessionId').equals(sessionId).toArray();
  const volume = sessionVolume(sets);

  // prior finished sessions of the same split → their volumes
  const priorSessions = await db.sessions
    .where('splitId')
    .equals(session.splitId)
    .filter((s) => s.id !== sessionId && s.finishedAt != null)
    .toArray();
  const priorVolumes: number[] = [];
  for (const p of priorSessions) {
    if (p.id == null) continue;
    const pSets = await db.sets.where('sessionId').equals(p.id).toArray();
    priorVolumes.push(sessionVolume(pSets));
  }
  const { isPR } = sessionVolumePR(volume, priorVolumes);

  const prsHit = session.prsHit ?? [];
  let finalPrs = prsHit;
  if (isPR) {
    finalPrs = [
      ...prsHit,
      { type: 'volume', value: Math.round(volume), date: session.date } satisfies PRRecord,
    ];
  }
  await db.sessions.update(sessionId, { finishedAt: Date.now(), prsHit: finalPrs });

  // persistent storage after a finished workout (iOS eviction shield).
  // Idempotent: no-ops when already granted.
  void requestPersistentStorage();

  return {
    durationMs: (session.finishedAt ?? Date.now()) - session.startedAt,
    volume,
    setCount: sets.length,
    prCount: finalPrs.length,
    volumePR: isPR,
  };
}

export async function deleteSession(sessionId: number): Promise<void> {
  await db.transaction('rw', [db.sessions, db.sets], async () => {
    await db.sets.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

/** Cardio log on CC sessions (type + minutes; minutes, not volume). */
export async function saveCardio(sessionId: number, cardio: CardioEntry[]): Promise<void> {
  await db.sessions.update(sessionId, { cardio });
}

/* ---------------- recovery checklist ---------------- */

export async function getRecovery(date: string): Promise<string[]> {
  const row = await db.recovery.get(date);
  return row?.checked ?? [];
}

export async function setRecovery(date: string, checked: string[]): Promise<void> {
  await db.recovery.put({ date, checked });
}

/* ---------------- bodyweight log ---------------- */

export async function addBodyweight(date: string, weightKg: number): Promise<void> {
  const existing = await db.bodyweight.where('date').equals(date).first();
  if (existing?.id != null) {
    await db.bodyweight.update(existing.id, { weightKg, createdAt: Date.now() });
  } else {
    await db.bodyweight.add({ date, weightKg, createdAt: Date.now() });
  }
}

export async function deleteBodyweight(id: number): Promise<void> {
  await db.bodyweight.delete(id);
}

/** Convenience for tests + boot preloading. */
export { todayStr };
