import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { RestTimer } from './RestTimer';
import { useAppStore } from '../state/useAppStore';
import { playChime } from '../effects/capabilities';

vi.mock('../effects/capabilities', () => ({
  playChime: vi.fn(),
}));
const chime = vi.mocked(playChime);

const T0 = 1_700_000_000_000;

/**
 * rAF harness. The countdown contract is "each frame derives remaining from
 * Date.now() against the absolute endsAt" — so we drive frames at arbitrary
 * times, including a 60s gap with NO frames (phone locked), and assert the
 * next frame reconciles exactly. setInterval is never involved. Cancellation
 * is honoured so stale ticks (from old effect closures) never run.
 */
const pending = new Map<number, FrameRequestCallback>();
let nextId = 1;
const realRAF = window.requestAnimationFrame.bind(window);
const realCancel = window.cancelAnimationFrame.bind(window);

function installRaf(): void {
  pending.clear();
  window.requestAnimationFrame = ((cb: FrameRequestCallback): number => {
    const id = nextId++;
    pending.set(id, cb);
    return id;
  }) as typeof requestAnimationFrame;
  window.cancelAnimationFrame = ((id: number): void => {
    pending.delete(id);
  }) as typeof cancelAnimationFrame;
}

/** Advance the clock by `ms`, then run one frame (act-wrapped for React). */
function frameAt(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms); // drives the faked Date only
    const snapshot = [...pending.values()];
    pending.clear();
    for (const cb of snapshot) cb(performance.now());
  });
}

function runFrames(): void {
  frameAt(0);
}

describe('<RestTimer /> (timestamp-based countdown)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(T0);
    installRaf();
    useAppStore.setState({ timer: { status: 'idle', endsAt: null, durationMs: 0, pausedRemaining: null } });
    chime.mockClear();
  });
  afterEach(() => {
    cleanup();
    window.requestAnimationFrame = realRAF;
    window.cancelAnimationFrame = realCancel;
    vi.useRealTimers();
  });

  it('renders nothing while idle, appears on start', () => {
    const { container } = render(<RestTimer />);
    expect(container.querySelector('.rest')).toBeNull();

    act(() => {
      useAppStore.getState().startRest(90);
    });
    const timer = screen.getByRole('timer');
    expect(timer).toBeInTheDocument();
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:30');
  });

  it('counts down from the absolute end time on each frame — no drift', () => {
    render(<RestTimer />);
    act(() => {
      useAppStore.getState().startRest(90);
    });
    const timer = screen.getByRole('timer');
    runFrames();
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:30');

    // THE LOCKED-PHONE CASE: 60 seconds pass with ZERO frames (rAF stopped).
    // The next frame reads the absolute end time and is exact.
    frameAt(60_000);
    expect(timer.querySelector('.rest__time')?.textContent).toBe('00:30');

    // past the end: completes exactly once, GO + chime
    frameAt(31_000);
    expect(screen.getByText('GO')).toBeInTheDocument();
    expect(chime).toHaveBeenCalledTimes(1);
    // a stray extra frame does not re-fire completion
    frameAt(1_000);
    expect(chime).toHaveBeenCalledTimes(1);
  });

  it('±15s adjustments move the absolute end time', () => {
    render(<RestTimer />);
    act(() => {
      useAppStore.getState().startRest(90);
    });
    const timer = screen.getByRole('timer');
    act(() => {
      useAppStore.getState().adjustRest(15_000);
    });
    runFrames();
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:45');
    act(() => {
      useAppStore.getState().adjustRest(-30_000);
    });
    runFrames();
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:15');
  });

  it('pause freezes the display; resume continues from the captured remaining', () => {
    render(<RestTimer />);
    act(() => {
      useAppStore.getState().startRest(90);
    });
    const timer = screen.getByRole('timer');
    frameAt(30_000);
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:00');
    act(() => {
      useAppStore.getState().pauseRest();
    });
    // 60s pass while paused — no live frames; display holds the captured value
    frameAt(60_000);
    expect(timer.querySelector('.rest__time')?.textContent).toBe('01:00');
    act(() => {
      useAppStore.getState().resumeRest();
    });
    frameAt(59_000);
    expect(timer.querySelector('.rest__time')?.textContent).toBe('00:01');
  });

  it('skip resets to idle; GO auto-dismisses', () => {
    render(<RestTimer />);
    act(() => {
      useAppStore.getState().startRest(60);
    });
    act(() => {
      screen.getByRole('button', { name: /skip rest/i }).click();
    });
    expect(useAppStore.getState().timer.status).toBe('idle');

    act(() => {
      useAppStore.getState().startRest(10);
    });
    frameAt(11_000);
    expect(screen.getByText('GO')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2500); // GO auto-dismiss timeout
    });
    expect(useAppStore.getState().timer.status).toBe('idle');
  });

  it('presets restart the rest at the tapped length', () => {
    render(<RestTimer />);
    act(() => {
      useAppStore.getState().startRest(60);
    });
    act(() => {
      screen.getByRole('button', { name: /restart rest at 180 seconds/i }).click();
    });
    const timer = screen.getByRole('timer');
    runFrames();
    expect(timer.querySelector('.rest__time')?.textContent).toBe('03:00');
  });
});
