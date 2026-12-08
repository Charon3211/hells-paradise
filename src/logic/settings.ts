import type { Unit } from './units';

/**
 * Settings live in localStorage (synchronous first paint, no IndexedDB race),
 * are mirrored into every backup, and degrade to defaults if storage fails —
 * a corrupt or unavailable store must never crash the terminal.
 */

export interface RecoveryItem {
  id: string;
  label: string;
}

export interface Settings {
  unit: Unit;
  restDefaultSeconds: number;
  recoveryItems: RecoveryItem[];
  hero3d: boolean;
  deviceTilt: boolean;
  a2hsDismissed: boolean;
}

export const DEFAULT_RECOVERY_ITEMS: RecoveryItem[] = [
  { id: 'sleep', label: 'Sleep target hit' },
  { id: 'water', label: 'Water goal' },
  { id: 'protein', label: 'Protein goal' },
  { id: 'mobility', label: '10-min mobility' },
  { id: 'walk', label: 'Light walk' },
  { id: 'foam-roll', label: 'Foam roll / stretch' },
];

export const DEFAULT_SETTINGS: Settings = {
  unit: 'kg',
  restDefaultSeconds: 90,
  recoveryItems: DEFAULT_RECOVERY_ITEMS,
  hero3d: true,
  deviceTilt: false,
  a2hsDismissed: false,
};

const KEY = 'hells-paradise.settings.v1';
const BACKUP_KEY = 'hells-paradise.lastBackupAt';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return normalizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode / quota — settings stay in memory for this session only.
  }
}

/** Defensive merge: anything invalid falls back to the default. */
export function normalizeSettings(raw: Partial<Settings>): Settings {
  const items = Array.isArray(raw.recoveryItems)
    ? raw.recoveryItems
        .filter((it): it is RecoveryItem => typeof it?.id === 'string' && typeof it?.label === 'string' && it.label.trim().length > 0)
        .slice(0, 12)
        .map((it) => ({ id: it.id.slice(0, 40), label: it.label.slice(0, 60) }))
    : DEFAULT_RECOVERY_ITEMS;
  return {
    unit: raw.unit === 'lb' ? 'lb' : 'kg',
    restDefaultSeconds: [60, 90, 120, 180].includes(raw.restDefaultSeconds ?? -1) ? (raw.restDefaultSeconds as number) : 90,
    recoveryItems: items.length > 0 ? items : DEFAULT_RECOVERY_ITEMS,
    hero3d: typeof raw.hero3d === 'boolean' ? raw.hero3d : true,
    deviceTilt: raw.deviceTilt === true,
    a2hsDismissed: raw.a2hsDismissed === true,
  };
}

export function getLastBackupAt(): number | null {
  try {
    const v = localStorage.getItem(BACKUP_KEY);
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function setLastBackupAt(t: number): void {
  try {
    localStorage.setItem(BACKUP_KEY, String(t));
  } catch {
    /* ignore */
  }
}
