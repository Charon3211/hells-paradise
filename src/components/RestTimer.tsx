import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAppStore } from '../state/useAppStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { deriveRemaining, formatClock, REST_PRESETS, ringFraction } from '../logic/timer';
import { playChime } from '../effects/capabilities';
import { IconPause, IconPlay, IconSkip } from './icons';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;
const R = 25;
const C = 2 * Math.PI * R;

/**
 * Floating rest timer. Timestamp-based: the ring and clock are written
 * imperatively from a requestAnimationFrame loop reading Date.now() against
 * the absolute `endsAt` — zero re-renders per frame, zero setInterval, and
 * exact behaviour across lock/background (rAF simply resumes and the math
 * catches up; completion fires once).
 */
export function RestTimer(): JSX.Element | null {
  const timer = useAppStore((s) => s.timer);
  const startRest = useAppStore((s) => s.startRest);
  const adjust = useAppStore((s) => s.adjustRest);
  const skip = useAppStore((s) => s.skipRest);
  const pause = useAppStore((s) => s.pauseRest);
  const resume = useAppStore((s) => s.resumeRest);
  const defaultRest = useSettingsStore((s) => s.settings.restDefaultSeconds);
  const reduced = useReducedMotion();

  const ringRef = useRef<SVGCircleElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const roRef = useRef<ResizeObserver | null>(null);
  const firedRef = useRef(false);
  const [phase, setPhase] = useState<'running' | 'paused' | 'go'>('running');

  const active = timer.status !== 'idle';
  const endsAt = timer.endsAt;
  const durationMs = timer.durationMs;
  const pausedRemaining = timer.pausedRemaining;

  // expose the live height so the finish bar can stack above (CSS var)
  useEffect(() => {
    if (active) return;
    roRef.current?.disconnect();
    roRef.current = null;
    document.documentElement.style.setProperty('--rest-h', '0px');
  }, [active]);
  useEffect(
    () => () => {
      roRef.current?.disconnect();
      document.documentElement.style.setProperty('--rest-h', '0px');
    },
    [],
  );

  // GO state auto-dismiss
  useEffect(() => {
    if (phase !== 'go') return;
    const t = window.setTimeout(() => skip(), 2400);
    return () => clearTimeout(t);
  }, [phase, skip]);

  // reset completion latch when a new rest starts
  useEffect(() => {
    if (timer.status === 'running') {
      firedRef.current = false;
      setPhase('running');
    } else if (timer.status === 'paused') {
      setPhase('paused');
    }
  }, [timer.status, endsAt, durationMs]);

  useEffect(() => {
    if (!active || endsAt == null) return;
    let raf = 0;

    const tick = (): void => {
      const now = Date.now();
      const remaining = deriveRemaining(endsAt, now);
      const frac = ringFraction(timer, now);
      if (ringRef.current) {
        ringRef.current.style.strokeDashoffset = String(C * (1 - frac));
      }
      if (timeRef.current) {
        timeRef.current.textContent = phase === 'paused' && pausedRemaining != null ? formatClock(pausedRemaining) : formatClock(remaining);
      }
      const last5 = remaining > 0 && remaining <= 5000;
      if (wrapRef.current) {
        wrapRef.current.classList.toggle('rest--pulse', last5 && !reduced);
      }
      if (remaining <= 0) {
        if (!firedRef.current) {
          firedRef.current = true;
          playChime();
          setPhase('go');
        }
        return; // stop the loop; GO overlay takes over
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // when hidden, rAF stops — reconcile immediately on visibility return
    const onVis = (): void => {
      if (document.visibilityState === 'visible') {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
    };
    // timer object identity changes on every action; read fields off it
  }, [active, endsAt, durationMs, phase, pausedRemaining, timer, reduced]);

  if (!active) return null;

  const preset = defaultRest;

  return (
    <AnimatePresence>
      <motion.div
        key="rest"
        ref={(el): void => {
          wrapRef.current = el;
          if (el && !roRef.current) {
            const el0 = el;
            // immediate measure, then live tracking when ResizeObserver exists
            document.documentElement.style.setProperty('--rest-h', `${Math.round(el0.offsetHeight)}px`);
            if (typeof ResizeObserver !== 'undefined') {
              roRef.current = new ResizeObserver(() => {
                document.documentElement.style.setProperty('--rest-h', `${Math.round(el0.offsetHeight)}px`);
              });
              roRef.current.observe(el0);
            }
          }
        }}
        className={`glass rest rest--done`}
        role="timer"
        aria-label={`Rest timer: ${formatClock(pausedRemaining ?? deriveRemaining(endsAt, Date.now()))} remaining`}
        initial={{ y: 120, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 120, opacity: 0 }}
        transition={SPRING}
      >
        <div className="rest__ring-wrap">
          <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">
            <circle cx="28" cy="28" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
            <circle
              ref={ringRef}
              cx="28"
              cy="28"
              r={R}
              fill="none"
              stroke="var(--day, #FF2D78)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C}
            />
          </svg>
          {phase === 'go' ? (
            <motion.span
              className="rest__time"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING}
              style={{ color: 'var(--day-hi, #FF5CA0)', fontSize: 15 }}
            >
              GO
            </motion.span>
          ) : (
            <span ref={timeRef} className="rest__time">
              {formatClock(pausedRemaining ?? durationMs)}
            </span>
          )}
        </div>
        <div className="rest__main">
          <span className="label label--pink">REST{timer.status === 'paused' ? ' // PAUSED' : ''}</span>
          <div className="rest__controls">
            {REST_PRESETS.map((p) => (
              <button
                key={p}
                className={`rest__ctrl${p === preset ? ' rest__ctrl--on' : ''}`}
                onClick={() => startRest(p)}
                aria-label={`restart rest at ${p} seconds`}
              >
                {p}S
              </button>
            ))}
            <button className="rest__ctrl" onClick={() => adjust(-15000)} aria-label="subtract 15 seconds">
              −15
            </button>
            <button className="rest__ctrl" onClick={() => adjust(15000)} aria-label="add 15 seconds">
              +15
            </button>
            {timer.status === 'running' ? (
              <motion.button whileTap={{ scale: 0.9 }} className="rest__ctrl" onClick={pause} aria-label="pause rest timer">
                <IconPause size={14} />
              </motion.button>
            ) : (
              <motion.button whileTap={{ scale: 0.9 }} className="rest__ctrl" onClick={resume} aria-label="resume rest timer">
                <IconPlay size={14} />
              </motion.button>
            )}
            <motion.button whileTap={{ scale: 0.9 }} className="rest__ctrl" onClick={skip} aria-label="skip rest">
              <IconSkip size={14} />
            </motion.button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
