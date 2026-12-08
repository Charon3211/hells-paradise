/**
 * Runtime capability helpers: soft chime (WebAudio, no audio files), wake
 * lock (feature-detected, silent failure — iOS Safari has no vibrate API),
 * and one-shot WebGL probing with caching.
 */

/* ---------------- chime ---------------- */

let ctx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Two-tone soft chime (E5 → A5), gentle gain envelope. */
export function playChime(): void {
  const ac = getAudioContext();
  if (!ac) return;
  try {
    const now = ac.currentTime;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    master.connect(ac.destination);
    for (const [freq, at, len] of [
      [659.25, 0, 0.5],
      [880, 0.16, 0.7],
    ] as const) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(1, now + at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + len);
      osc.connect(gain).connect(master);
      osc.start(now + at);
      osc.stop(now + at + len + 0.05);
    }
  } catch {
    /* audio unavailable — the visual pulse carries the signal */
  }
}

/** iOS requires a user gesture before audio can start. */
export function primeAudioOnGesture(): void {
  const prime = (): void => {
    getAudioContext();
    window.removeEventListener('pointerdown', prime);
    window.removeEventListener('keydown', prime);
  };
  window.addEventListener('pointerdown', prime, { once: true, passive: true });
  window.addEventListener('keydown', prime, { once: true, passive: true });
}

/* ---------------- wake lock ---------------- */

interface SentinelLike {
  release: () => Promise<void>;
  addEventListener: (type: string, listener: () => void) => void;
}

let sentinel: SentinelLike | null = null;

/** Requests a screen wake lock while a session is active. Fails silently. */
export async function acquireWakeLock(): Promise<void> {
  try {
    if (!('wakeLock' in navigator) || sentinel) return;
    const wl = (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<SentinelLike> } }).wakeLock;
    const s = await wl.request('screen');
    sentinel = s;
    s.addEventListener('release', () => {
      sentinel = null;
    });
  } catch {
    /* denied / unsupported — ignore */
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    await sentinel?.release();
  } catch {
    /* ignore */
  }
  sentinel = null;
}

/** Re-acquire after the tab becomes visible again (lock is dropped on hide). */
export function setupWakeLockVisibilityHandling(): () => void {
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') {
      if (wakeLockWanted) void acquireWakeLock();
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => document.removeEventListener('visibilitychange', onVisible);
}

let wakeLockWanted = false;

export function setWakeLockWanted(wanted: boolean): void {
  wakeLockWanted = wanted;
  if (wanted) void acquireWakeLock();
  else void releaseWakeLock();
}

/* ---------------- WebGL probe ---------------- */

let webglCache: boolean | null = null;

/** One-shot WebGL support probe (used to gate the lazy 3D chunk). */
export function webglSupported(): boolean {
  if (webglCache != null) return webglCache;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    webglCache = gl != null;
    if (gl) {
      const lose = gl.getExtension('WEBGL_lose_context');
      lose?.loseContext();
    }
  } catch {
    webglCache = false;
  }
  return webglCache;
}

export function resetWebglCacheForTests(): void {
  webglCache = null;
}

/* ---------------- storage persistence ---------------- */

/** Requests persistent storage (called after the first finished workout). */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist == null) return false;
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isStoragePersisted(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persisted == null) return null;
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}
