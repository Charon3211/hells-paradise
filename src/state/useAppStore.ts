import { create } from 'zustand';
import type { PRRecord } from '../data/types';
import {
  adjustRest,
  initialRestTimer,
  pauseRest,
  resumeRest,
  skipRest,
  startRest,
  type RestTimerState,
} from '../logic/timer';

export interface Toast {
  id: number;
  message: string;
  kind: 'info' | 'error' | 'success';
}

/**
 * Ephemeral UI state (persisted data lives in Dexie / localStorage):
 * boot gate, toast queue, PR celebration queue, the rest timer, 3D tilt.
 */
interface AppStore {
  booted: boolean;
  setBooted(): void;

  toasts: Toast[];
  pushToast(message: string, kind?: Toast['kind']): void;
  dismissToast(id: number): void;

  /** PR celebrations queue — one at a time, skippable, never blocking. */
  prQueue: PRRecord[][];
  celebrate(prs: PRRecord[]): void;
  dismissCelebration(): void;

  timer: RestTimerState;
  startRest(seconds: number): void;
  adjustRest(deltaMs: number): void;
  skipRest(): void;
  pauseRest(): void;
  resumeRest(): void;

  /** Hero parallax target (-1..1) fed by touch drag / device orientation. */
  tilt: { x: number; y: number };
  setTilt(x: number, y: number): void;

  /** Incremented to fire the 3D shockwave on PR. */
  prBurst: number;
}

let toastId = 0;

export const useAppStore = create<AppStore>((set, get) => ({
  booted: false,
  setBooted: () => set({ booted: true }),

  toasts: [],
  pushToast: (message, kind = 'info') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { id, message, kind }] });
    window.setTimeout(() => get().dismissToast(id), 4200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  prQueue: [],
  celebrate: (prs) => {
    if (prs.length === 0) return;
    set({ prQueue: [...get().prQueue, prs], prBurst: get().prBurst + 1 });
  },
  dismissCelebration: () => set({ prQueue: get().prQueue.slice(1) }),

  timer: initialRestTimer,
  startRest: (seconds) => set({ timer: startRest(get().timer, seconds, Date.now()) }),
  adjustRest: (deltaMs) => set({ timer: adjustRest(get().timer, deltaMs, Date.now()) }),
  skipRest: () => set({ timer: skipRest(get().timer) }),
  pauseRest: () => set({ timer: pauseRest(get().timer, Date.now()) }),
  resumeRest: () => set({ timer: resumeRest(get().timer, Date.now()) }),

  tilt: { x: 0, y: 0 },
  setTilt: (x, y) => set({ tilt: { x, y } }),

  prBurst: 0,
}));
