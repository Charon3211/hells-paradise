import type { ExerciseDef, MuscleGroup, SplitDef, SplitEntry, SplitId, VolumeBucket } from './types';

/**
 * Exercise catalog. Identity is `id` — NOT the day. Shared exercises
 * (Incline Press, Overhead Press, Lat Pulldown, Hack Squat, RDL, …) reuse
 * one id across splits so PR history and progression aggregate globally,
 * while each logged session still records which split/day it belonged to.
 */
export const EXERCISES: ExerciseDef[] = [
  { id: 'incline-press', name: 'Incline Press', type: 'weight-reps', muscle: 'chest' },
  { id: 'pec-deck', name: 'Pec Deck', type: 'weight-reps', muscle: 'chest' },
  { id: 'high-to-low-cable-fly', name: 'High-to-Low Cable Fly', type: 'weight-reps', muscle: 'chest' },
  { id: 'overhead-press', name: 'Overhead Press', type: 'weight-reps', muscle: 'shoulders' },
  { id: 'cable-lateral-raise', name: 'Cable Lateral Raise', type: 'weight-reps', muscle: 'shoulders' },
  { id: 'tricep-oh-extension', name: 'Overhead Extension', type: 'weight-reps', muscle: 'triceps' },
  { id: 'tricep-pushdown', name: 'Pushdown', type: 'weight-reps', muscle: 'triceps' },
  { id: 'lat-pulldown', name: 'Lat Pulldown', type: 'weight-reps', muscle: 'back' },
  { id: 'chest-supported-row', name: 'Chest-Supported Row', type: 'weight-reps', muscle: 'back' },
  { id: 'seated-cable-row', name: 'Seated Cable Row', type: 'weight-reps', muscle: 'back' },
  { id: 'face-pulls', name: 'Face Pulls', type: 'weight-reps', muscle: 'rear-delts' },
  { id: 'incline-db-curl', name: 'Incline Dumbbell Curl', type: 'weight-reps', muscle: 'biceps' },
  { id: 'preacher-spider-curl', name: 'Preacher / Spider Curl', type: 'weight-reps', muscle: 'biceps' },
  { id: 'hack-squat', name: 'Hack Squat', type: 'weight-reps', muscle: 'quads' },
  { id: 'romanian-deadlift', name: 'Romanian Deadlift', type: 'weight-reps', muscle: 'hamstrings' },
  { id: 'seated-leg-curl', name: 'Seated Leg Curl', type: 'weight-reps', muscle: 'hamstrings' },
  { id: 'hip-thrust', name: 'Hip Thrust', type: 'weight-reps', muscle: 'glutes' },
  { id: 'calf-raise', name: 'Calf Raise', type: 'weight-reps', muscle: 'calves' },
  { id: 'hammer-curl', name: 'Hammer Curl', type: 'weight-reps', muscle: 'biceps' },
  { id: 'dips', name: 'Dips', type: 'bodyweight', muscle: 'triceps' },
  { id: 'rope-overhead-extension', name: 'Rope Overhead Extension', type: 'weight-reps', muscle: 'triceps' },
  { id: 'hanging-leg-raise', name: 'Hanging Leg Raise', type: 'bodyweight', muscle: 'core' },
  { id: 'cable-crunch', name: 'Cable Crunch', type: 'weight-reps', muscle: 'core' },
  { id: 'vacuum', name: 'Vacuum', type: 'timed', muscle: 'core' },
  { id: 'plank', name: 'Plank', type: 'timed', muscle: 'core' },
];

const byId = new Map(EXERCISES.map((e) => [e.id, e]));
export const getExercise = (id: string): ExerciseDef => {
  const ex = byId.get(id);
  if (!ex) throw new Error(`Unknown exerciseId: ${id}`);
  return ex;
};

const entry = (exerciseId: string): SplitEntry => ({ exerciseId });

/** Linked A/B superset pair within a split. */
const superset = (key: string, a: string, b: string): SplitEntry[] => [
  { exerciseId: a, superset: 'A', supersetKey: key },
  { exerciseId: b, superset: 'B', supersetKey: key },
];

export const SPLITS: Record<SplitId, SplitDef> = {
  PSH: {
    id: 'PSH',
    code: 'PSH',
    name: 'Push',
    subtitle: 'Chest · Shoulders · Triceps',
    entries: [
      entry('incline-press'),
      entry('pec-deck'),
      entry('high-to-low-cable-fly'),
      entry('overhead-press'),
      entry('cable-lateral-raise'),
      ...superset('psh-triceps', 'tricep-oh-extension', 'tricep-pushdown'),
    ],
  },
  PUL: {
    id: 'PUL',
    code: 'PUL',
    name: 'Pull',
    subtitle: 'Back · Rear Delts · Biceps',
    entries: [
      entry('lat-pulldown'),
      entry('chest-supported-row'),
      entry('seated-cable-row'),
      entry('face-pulls'),
      entry('incline-db-curl'),
      entry('preacher-spider-curl'),
    ],
  },
  LEG: {
    id: 'LEG',
    code: 'LEG',
    name: 'Legs',
    subtitle: 'Quads · Hams · Glutes',
    entries: [
      entry('hack-squat'),
      entry('romanian-deadlift'),
      entry('seated-leg-curl'),
      entry('hip-thrust'),
      entry('calf-raise'),
    ],
  },
  UPR: {
    id: 'UPR',
    code: 'UPR',
    name: 'Upper',
    subtitle: 'V-Taper Symmetry',
    entries: [
      entry('incline-press'),
      entry('lat-pulldown'),
      entry('overhead-press'),
      entry('chest-supported-row'),
      entry('cable-lateral-raise'),
      entry('face-pulls'),
      entry('hammer-curl'),
      ...superset('upr-triceps', 'dips', 'rope-overhead-extension'),
    ],
  },
  LWR: {
    id: 'LWR',
    code: 'LWR',
    name: 'Lower',
    subtitle: 'Posterior & Foundation',
    entries: [
      entry('hack-squat'),
      entry('romanian-deadlift'),
      entry('seated-leg-curl'),
      entry('hip-thrust'),
      entry('calf-raise'),
    ],
  },
  CC: {
    id: 'CC',
    code: 'CC',
    name: 'Cardio & Core',
    subtitle: 'Cardio & Core Conditioning',
    entries: [entry('hanging-leg-raise'), entry('cable-crunch'), entry('vacuum'), entry('plank')],
  },
  RST: {
    id: 'RST',
    code: 'RST',
    name: 'Active Recovery',
    subtitle: 'Rest Day',
    entries: [],
  },
};

export const SPLIT_IDS: SplitId[] = ['PSH', 'PUL', 'LEG', 'UPR', 'LWR', 'CC', 'RST'];

/** Display order for pickers. */
export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: 'CHEST',
  shoulders: 'SHOULDERS',
  triceps: 'TRICEPS',
  back: 'BACK',
  'rear-delts': 'REAR DELTS',
  biceps: 'BICEPS',
  quads: 'QUADS',
  hamstrings: 'HAMS',
  glutes: 'GLUTES',
  calves: 'CALVES',
  core: 'CORE',
};

const BUCKET_OF: Record<MuscleGroup, VolumeBucket> = {
  chest: 'chest',
  back: 'back',
  'rear-delts': 'back',
  shoulders: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  quads: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  calves: 'legs',
  core: 'core',
};

export const VOLUME_BUCKETS: VolumeBucket[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core'];
export const VOLUME_BUCKET_LABELS: Record<VolumeBucket, string> = {
  chest: 'CHEST',
  back: 'BACK',
  shoulders: 'SHOULDERS',
  arms: 'ARMS',
  legs: 'LEGS',
  core: 'CORE',
};

export const bucketOf = (muscle: MuscleGroup): VolumeBucket => BUCKET_OF[muscle];

/** Per-day accent tints (pink/maroon family). Values verified by scripts/check-contrast.mjs. */
export interface DayAccent {
  base: string;
  hi: string;
}

export const DAY_ACCENTS: Record<SplitId, DayAccent> = {
  PSH: { base: '#FF2D78', hi: '#FF5CA0' }, // hot pink
  PUL: { base: '#D6247F', hi: '#F45FA8' }, // deep magenta
  LEG: { base: '#C4154A', hi: '#FF4D6D' }, // crimson
  UPR: { base: '#E4498B', hi: '#FF7AB0' }, // rose
  LWR: { base: '#B52258', hi: '#E0609E' }, // wine
  CC: { base: '#FF5C72', hi: '#FF8FA9' }, // coral-pink
  RST: { base: '#A04258', hi: '#C98BA4' }, // muted maroon
};

/** Groups a split's entries into render units: singles and A/B superset pairs. */
export type SplitGroup =
  | { kind: 'single'; entry: SplitEntry; number: number }
  | { kind: 'superset'; a: SplitEntry; b: SplitEntry; key: string; number: number };

export function splitGroups(splitId: SplitId): SplitGroup[] {
  const entries = SPLITS[splitId].entries;
  const groups: SplitGroup[] = [];
  let number = 0;
  for (let i = 0; i < entries.length; i++) {
    number++;
    const e = entries[i];
    if (e.supersetKey) {
      const partner = entries[i + 1];
      if (partner?.supersetKey === e.supersetKey) {
        groups.push({ kind: 'superset', a: e, b: partner, key: e.supersetKey, number });
        i++;
      } else {
        groups.push({ kind: 'single', entry: e, number });
      }
    } else {
      groups.push({ kind: 'single', entry: e, number });
    }
  }
  return groups;
}
