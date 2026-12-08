import type { SessionRow, SetRow } from '../data/types';

/**
 * Auto-fill / ghost logic. For each set index we look up the same-index set
 * from the most recent previous session that trained this exercise; beyond
 * that session's count we repeat its last set (standard progression UX).
 */

export interface LastPerformance {
  /** Sets of the previous session for this exercise, ordered by index. */
  sets: SetRow[];
  date: string;
}

/** Most recent other session (excluding the current one) that logged this exercise. */
export function lastPerformance(
  exerciseId: string,
  allSets: SetRow[],
  sessions: SessionRow[],
  currentSessionId: number | null,
): LastPerformance | null {
  const sessionById = new Map<number, SessionRow>();
  for (const s of sessions) if (s.id != null) sessionById.set(s.id, s);

  // group this exercise's sets by session
  const bySession = new Map<number, SetRow[]>();
  for (const set of allSets) {
    if (set.exerciseId !== exerciseId || set.sessionId === currentSessionId) continue;
    const arr = bySession.get(set.sessionId);
    if (arr) arr.push(set);
    else bySession.set(set.sessionId, [set]);
  }
  if (bySession.size === 0) return null;

  // most recent session = latest date, tie-break by startedAt
  let bestSessionId: number | null = null;
  let bestKey = '';
  for (const sid of bySession.keys()) {
    const s = sessionById.get(sid);
    if (!s) continue;
    const key = `${s.date}|${String(s.startedAt).padStart(14, '0')}`;
    if (key > bestKey) {
      bestKey = key;
      bestSessionId = sid;
    }
  }
  if (bestSessionId == null) return null;
  const sets = (bySession.get(bestSessionId) ?? []).slice().sort((a, b) => a.index - b.index);
  if (sets.length === 0) return null;
  return { sets, date: sessionById.get(bestSessionId)?.date ?? sets[0].date };
}

/** The ghost for set N: same index in the last session, else its last set. */
export function ghostSet(last: LastPerformance | null, index: number): SetRow | null {
  if (!last) return null;
  if (index < last.sets.length) return last.sets[index];
  return last.sets[last.sets.length - 1] ?? null;
}
