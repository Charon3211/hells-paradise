/**
 * Rest timer — timestamp-based by contract.
 *
 * We store the ABSOLUTE end time (epoch ms) and derive remaining time from
 * Date.now() on every animation frame. Nothing accumulates ticks, so the
 * timer stays exact when the phone locks, the app backgrounds, or rAF stops
 * entirely (screen locked ⇒ no frames; the math reconciles on the next frame).
 * setInterval is never used for countdown.
 */

export const REST_PRESETS = [60, 90, 120, 180] as const;

export interface RestTimerState {
  status: 'idle' | 'running' | 'paused';
  /** Absolute epoch-ms when the rest ends (only meaningful while running). */
  endsAt: number | null;
  /** Total configured rest in ms (for the ring fraction). */
  durationMs: number;
  /** Remaining ms captured at pause time. */
  pausedRemaining: number | null;
}

export const initialRestTimer: RestTimerState = {
  status: 'idle',
  endsAt: null,
  durationMs: 0,
  pausedRemaining: null,
};

/** Remaining ms — the single source of truth. */
export function deriveRemaining(endsAt: number | null, now: number): number {
  if (endsAt == null) return 0;
  return Math.max(0, endsAt - now);
}

export function startRest(_state: RestTimerState, seconds: number, now: number): RestTimerState {
  const ms = Math.max(1, Math.round(seconds * 1000));
  return { status: 'running', endsAt: now + ms, durationMs: ms, pausedRemaining: null };
}

/** ±15s adjustments (or any delta) applied to the absolute end time. */
export function adjustRest(state: RestTimerState, deltaMs: number, now: number): RestTimerState {
  if (state.status === 'running' && state.endsAt != null) {
    const target = Math.max(now + 1000, state.endsAt + deltaMs);
    return { ...state, endsAt: target, durationMs: Math.max(state.durationMs, target - now) };
  }
  if (state.status === 'paused' && state.pausedRemaining != null) {
    return { ...state, pausedRemaining: Math.max(1000, state.pausedRemaining + deltaMs) };
  }
  return state;
}

export function skipRest(_state: RestTimerState): RestTimerState {
  return initialRestTimer;
}

export function pauseRest(state: RestTimerState, now: number): RestTimerState {
  if (state.status !== 'running' || state.endsAt == null) return state;
  return { ...state, status: 'paused', pausedRemaining: deriveRemaining(state.endsAt, now), endsAt: null };
}

export function resumeRest(state: RestTimerState, now: number): RestTimerState {
  if (state.status !== 'paused' || state.pausedRemaining == null) return state;
  return { ...state, status: 'running', endsAt: now + state.pausedRemaining, pausedRemaining: null };
}

/** '01:30' — mono clock display. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Ring fraction 0..1 (remaining / configured duration). */
export function ringFraction(state: RestTimerState, now: number): number {
  if (state.status === 'paused') {
    return state.durationMs > 0 ? Math.min(1, (state.pausedRemaining ?? 0) / state.durationMs) : 0;
  }
  if (state.status !== 'running' || state.endsAt == null || state.durationMs <= 0) return 0;
  return Math.min(1, deriveRemaining(state.endsAt, now) / state.durationMs);
}
