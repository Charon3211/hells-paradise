import { describe, expect, it } from 'vitest';
import {
  adjustRest,
  deriveRemaining,
  formatClock,
  initialRestTimer,
  pauseRest,
  REST_PRESETS,
  resumeRest,
  ringFraction,
  skipRest,
  startRest,
} from './timer';

const T0 = 1_700_000_000_000;

describe('rest timer (timestamp-based)', () => {
  it('presets are 60/90/120/180', () => {
    expect([...REST_PRESETS]).toEqual([60, 90, 120, 180]);
  });

  it('deriveRemaining is exact, never negative', () => {
    const endsAt = T0 + 90_000;
    expect(deriveRemaining(endsAt, T0)).toBe(90_000);
    expect(deriveRemaining(endsAt, T0 + 60_000)).toBe(30_000);
    expect(deriveRemaining(endsAt, T0 + 200_000)).toBe(0);
    expect(deriveRemaining(null, T0)).toBe(0);
  });

  it('THE HIDDEN-60s CASE: correct after the page stops rendering', () => {
    // start a 90s rest, then the phone locks: no rAF, no timers, nothing.
    const state = startRest(initialRestTimer, 90, T0);
    // 60 seconds pass with zero ticks — the math is absolute, so the next
    // frame reads the same truth as a live one.
    const remainingAfterHidden = deriveRemaining(state.endsAt, T0 + 60_000);
    expect(remainingAfterHidden).toBe(30_000);
    // …and completion fires exactly once it crosses zero
    expect(deriveRemaining(state.endsAt, T0 + 90_000)).toBe(0);
    expect(deriveRemaining(state.endsAt, T0 + 90_001)).toBe(0);
  });

  it('no drift across long hidden periods', () => {
    const state = startRest(initialRestTimer, 180, T0);
    // hidden for 3 hours: not -2.5 hours, just clamped zero
    expect(deriveRemaining(state.endsAt, T0 + 3 * 3_600_000)).toBe(0);
  });

  it('start stores an absolute end time and the duration', () => {
    const state = startRest(initialRestTimer, 120, T0);
    expect(state.status).toBe('running');
    expect(state.endsAt).toBe(T0 + 120_000);
    expect(state.durationMs).toBe(120_000);
  });

  it('±15s adjusts the absolute end time, floored at 1s remaining', () => {
    const state = startRest(initialRestTimer, 60, T0);
    const plus = adjustRest(state, 15_000, T0);
    expect(plus.endsAt).toBe(T0 + 75_000);
    const minus = adjustRest(state, -15_000, T0);
    expect(minus.endsAt).toBe(T0 + 45_000);
    // shaving below the floor keeps ≥1s
    const floored = adjustRest(state, -59_900, T0);
    expect(floored.endsAt).toBeGreaterThan(T0);
    expect(deriveRemaining(floored.endsAt, T0)).toBeGreaterThanOrEqual(1000);
  });

  it('skip resets to idle', () => {
    const state = skipRest(startRest(initialRestTimer, 60, T0));
    expect(state).toEqual(initialRestTimer);
    expect(deriveRemaining(state.endsAt, T0)).toBe(0);
  });

  it('pause captures the true remaining; resume re-anchors to now', () => {
    const running = startRest(initialRestTimer, 90, T0);
    // 30s elapse, then pause
    const paused = pauseRest(running, T0 + 30_000);
    expect(paused.status).toBe('paused');
    expect(paused.pausedRemaining).toBe(60_000);
    // time keeps passing while paused…
    const resumed = resumeRest(paused, T0 + 120_000);
    // …but the remaining was captured: endsAt = now + 60s
    expect(resumed.endsAt).toBe(T0 + 180_000);
    expect(deriveRemaining(resumed.endsAt, T0 + 120_000)).toBe(60_000);
  });

  it('adjust while paused changes the captured remaining', () => {
    const paused = pauseRest(startRest(initialRestTimer, 90, T0), T0 + 30_000);
    expect(paused.pausedRemaining).toBe(60_000);
    const more = adjustRest(paused, 15_000, T0 + 30_000);
    expect(more.pausedRemaining).toBe(75_000);
  });

  it('ring fraction depletes 1 → 0 and clamps', () => {
    const state = startRest(initialRestTimer, 100, T0);
    expect(ringFraction(state, T0)).toBe(1);
    expect(ringFraction(state, T0 + 50_000)).toBeCloseTo(0.5, 5);
    expect(ringFraction(state, T0 + 100_000)).toBe(0);
    expect(ringFraction(state, T0 + 150_000)).toBe(0);
  });

  it('clock format is mm:ss, ceiling on partial seconds', () => {
    expect(formatClock(90_000)).toBe('01:30');
    expect(formatClock(60_000)).toBe('01:00');
    expect(formatClock(59_999)).toBe('01:00'); // 59.999s displays as 01:00
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(125_000)).toBe('02:05');
  });

  it('adjusting a finished/idle timer is a no-op', () => {
    expect(adjustRest(initialRestTimer, 15_000, T0)).toEqual(initialRestTimer);
  });
});
