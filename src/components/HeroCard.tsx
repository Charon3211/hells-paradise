import { memo, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAppStore } from '../state/useAppStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { webglSupported } from '../effects/capabilities';
import { formatVolume } from '../logic/units';
import { RollingNumber } from './RollingNumber';

const Hero3D = lazy(() => import('../three/Hero3D'));

const R = 52;
const C = 2 * Math.PI * R;

/** 2D SVG ring — the instant first paint, the reduced-motion view, and the WebGL-failure fallback. */
function Ring2D({ progress }: { progress: number }): JSX.Element {
  return (
    <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden="true">
      <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="7" />
      <motion.circle
        cx="60"
        cy="60"
        r={R}
        fill="none"
        stroke="url(#hero-2d-g)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={C}
        initial={{ strokeDashoffset: C }}
        animate={{ strokeDashoffset: C * (1 - progress) }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        transform="rotate(-90 60 60)"
      />
      <defs>
        <linearGradient id="hero-2d-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF5CA0" />
          <stop offset="1" stopColor="#FF2D78" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export interface HeroStats {
  activeDays: number;
  sessionsThisWeek: number;
  streak: number;
  weekVolumeKg: number;
}

/**
 * Home hero: weekly-progress ring (2D SVG immediately; glossy 3D ring
 * crossfades in when the lazy chunk lands). Touch drag tilts the scene;
 * the DOM overlay always renders the numbers.
 */
export const HeroCard = memo(function HeroCard({ stats }: { stats: HeroStats }): JSX.Element {
  const reduced = useReducedMotion();
  const hero3dSetting = useSettingsStore((s) => s.settings.hero3d);
  const deviceTilt = useSettingsStore((s) => s.settings.deviceTilt);
  const unit = useSettingsStore((s) => s.settings.unit);
  const setTilt = useAppStore((s) => s.setTilt);

  const [use3D, setUse3D] = useState(false);
  const [threeReady, setThreeReady] = useState(false);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const allow3D = hero3dSetting && !reduced && webglSupported();

  // warm the lazy chunk after first paint (idle), so it's ready but never blocking
  useEffect(() => {
    if (!allow3D) return;
    const idle = (cb: () => void): number => window.setTimeout(cb, 900);
    const ric = window.requestIdleCallback ?? idle;
    const t = (ric as (cb: () => void) => number)(() => setUse3D(true));
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(t as number);
      else clearTimeout(t as number);
    };
  }, [allow3D]);

  // parallax tilt from touch drag (device orientation only with permission — see Settings)
  useEffect(() => {
    if (!deviceTilt) return;
    const onOrient = (e: DeviceOrientationEvent): void => {
      const gx = e.gamma ?? 0; // left-right tilt deg
      const gy = e.beta ?? 0; // front-back
      setTilt(Math.max(-1, Math.min(1, gx / 30)), Math.max(-1, Math.min(1, (gy - 45) / 30)));
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [deviceTilt, setTilt]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    dragRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    setTilt(Math.max(-1, Math.min(1, dx / 40)), Math.max(-1, Math.min(1, dy / 40)));
  };
  const endDrag = (): void => {
    dragRef.current = null;
    setTilt(0, 0);
  };

  const progress = Math.min(1, stats.activeDays / 7);

  return (
    <motion.div
      className="glass glass--r36 hero"
      data-tilt
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30, delay: 0.06 }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      aria-label={`This week: ${stats.activeDays} of 7 active days, streak ${stats.streak}`}
    >
      <span className="glow-layer" />
      <div className="hero__stage">
        {/* 2D ring: instant paint; crossfades out once the 3D ring is live */}
        <motion.div
          className="hero__ring2d"
          animate={{ opacity: allow3D && use3D && threeReady ? 0 : 1 }}
          transition={{ duration: 0.5 }}
        >
          <Ring2D progress={progress} />
        </motion.div>
        {allow3D && use3D && (
          <Suspense fallback={null}>
            <motion.div
              className="hero__canvas"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6 }}
              onAnimationComplete={() => setThreeReady(true)}
            >
              <Hero3D progress={progress} />
            </motion.div>
          </Suspense>
        )}
      </div>
      <div className="hero__overlay">
        <div className="hero__stats">
          <div className="hero__stat">
            <RollingNumber value={stats.activeDays} decimals={0} className="num" />
            <span className="label">/ 7 DAYS</span>
          </div>
          <div className="hero__stat">
            <RollingNumber value={stats.streak} decimals={0} className="num" />
            <span className="label">STREAK</span>
          </div>
          <div className="hero__stat">
            <span className="num" style={{ fontSize: 20 }}>
              {formatVolume(stats.weekVolumeKg, unit)}
            </span>
            <span className="label">VOL {unit === 'kg' ? 'KG' : 'LB'}</span>
          </div>
        </div>
        <span className="label label--pink" style={{ marginBottom: 2 }}>
          THIS WEEK // {stats.sessionsThisWeek} SESSION{stats.sessionsThisWeek === 1 ? '' : 'S'}
        </span>
      </div>
    </motion.div>
  );
});
