/** Domain types for HELL'S PARADISE // V-TAPER TERMINAL. */

export type SplitId = 'PSH' | 'PUL' | 'LEG' | 'UPR' | 'LWR' | 'CC' | 'RST';

export type ExerciseType = 'weight-reps' | 'bodyweight' | 'timed';

export type MuscleGroup =
  | 'chest'
  | 'shoulders'
  | 'triceps'
  | 'back'
  | 'rear-delts'
  | 'biceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core';

/** Volume buckets used by the weekly volume chart (6 series max). */
export type VolumeBucket = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';

export interface ExerciseDef {
  /** Stable identity — PRs and progression aggregate on this, across splits. */
  id: string;
  name: string;
  type: ExerciseType;
  muscle: MuscleGroup;
}

export interface SplitEntry {
  exerciseId: string;
  /** Present when the entry is half of a linked A/B superset. */
  superset?: 'A' | 'B';
  /** Links the two halves of a superset within a split. */
  supersetKey?: string;
}

export interface SplitDef {
  id: SplitId;
  /** Short code, e.g. "PSH". */
  code: SplitId;
  /** Long name, e.g. "Push". */
  name: string;
  /** e.g. "Chest · Shoulders · Triceps". */
  subtitle: string;
  entries: SplitEntry[];
}

export interface CardioEntry {
  type: string;
  minutes: number;
}

/** A training session: one date + one split. Data identity is (date, splitId). */
export interface SessionRow {
  id?: number;
  date: string; // local YYYY-MM-DD
  splitId: SplitId;
  startedAt: number; // epoch ms
  finishedAt?: number;
  /** PRs recorded during this session (log of moments, board recomputes live). */
  prsHit?: PRRecord[];
  cardio?: CardioEntry[];
}

export type PRType = 'weight' | 'e1rm' | 'rep' | 'duration' | 'volume';

export interface PRRecord {
  type: PRType;
  exerciseId?: string; // absent for session-volume records
  value: number;
  reps?: number;
  weightKg?: number;
  seconds?: number;
  date: string;
  setId?: number;
}

/** One logged set. Weight is always stored in kg. */
export interface SetRow {
  id?: number;
  sessionId: number;
  exerciseId: string;
  date: string; // denormalised for per-day queries
  /** 0-based set index within (session, exercise); superset pairs share an index. */
  index: number;
  weightKg: number;
  reps?: number;
  seconds?: number;
  rpe?: number;
  warmup: boolean;
  createdAt: number;
}

export interface BodyweightRow {
  id?: number;
  date: string;
  weightKg: number;
  createdAt: number;
}

/** Recovery checklist state — one row per date. */
export interface RecoveryRow {
  date: string;
  /** Item ids currently checked. */
  checked: string[];
}

export interface MetaRow {
  key: string;
  value: unknown;
}

/** Backup file (see src/logic/backup.ts). */
export interface BackupFile {
  format: 'hells-paradise-backup';
  schemaVersion: 1;
  exportedAt: string;
  data: {
    sessions: SessionRow[];
    sets: SetRow[];
    bodyweight: BodyweightRow[];
    recovery: RecoveryRow[];
    settings: Record<string, unknown>;
  };
}
