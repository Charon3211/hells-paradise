import Dexie, { type Table } from 'dexie';
import type { BodyweightRow, MetaRow, RecoveryRow, SessionRow, SetRow } from '../data/types';

/**
 * Dexie (IndexedDB) store. Schema is versioned; every bump ships an upgrade
 * path so installed data survives app updates. See README "Data schema".
 *
 * v1 — sessions, sets, meta
 * v2 — adds sets.date index, bodyweight + recovery tables (current)
 */
export class TerminalDB extends Dexie {
  sessions!: Table<SessionRow, number>;
  sets!: Table<SetRow, number>;
  bodyweight!: Table<BodyweightRow, number>;
  recovery!: Table<RecoveryRow, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('hells-paradise');
    this.version(1).stores({
      sessions: '++id, date, splitId',
      sets: '++id, sessionId, exerciseId',
      meta: 'key',
    });
    this.version(2)
      .stores({
        sessions: '++id, date, splitId',
        sets: '++id, sessionId, exerciseId, date',
        meta: 'key',
        bodyweight: '++id, date',
        recovery: 'date',
      })
      .upgrade(async (tx) => {
        // v2 denormalises sets.date so per-day queries don't need a join.
        const sessions = await tx.table('sessions').toArray();
        const dateOf = new Map<number, string>();
        for (const s of sessions) dateOf.set(s.id as number, s.date);
        await tx.table('sets').toCollection().modify((set: SetRow) => {
          if (!set.date && set.sessionId != null) set.date = dateOf.get(set.sessionId) ?? '';
        });
      });
  }
}

export const db = new TerminalDB();

/** Opens the DB with explicit error translation (Private Mode etc.). */
export async function openDatabase(): Promise<void> {
  try {
    await db.open();
  } catch (err) {
    throw new Error(
      'IndexedDB unavailable — iOS Private Browsing or a blocked storage quota. ' +
        `Open the terminal in a normal tab: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
