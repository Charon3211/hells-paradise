import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Monogram } from './icons';

/**
 * Cold-start boot sequence (~1.4s, skippable by tap, once per cold start).
 * Data/DB/fonts load in parallel while this plays; reduced-motion users get
 * an instant reveal.
 */
const LINES = [
  'V-TAPER TERMINAL v1.0',
  'INITIALIZING…',
  "LOADING HELL'S PARADISE…",
  'DB // INDEXEDDB READY',
  'FONTS // CACHED',
  'SESSION // ONLINE',
];

const BOOT_KEY = 'hp.bootedOnce';

export function Boot({ onDone }: { onDone: () => void }): JSX.Element {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const doneRef = useRef(false);
  const finish = (): void => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      sessionStorage.setItem(BOOT_KEY, '1');
    } catch {
      /* private mode — boot simply replays next cold start */
    }
    onDone();
  };

  useEffect(() => {
    if (reduced) {
      finish();
      return;
    }
    const perLine = 210; // ~1.4s total incl. bar settle
    const timers = LINES.map((_, i) => window.setTimeout(() => setStep(i + 1), perLine * i));
    const end = window.setTimeout(finish, perLine * LINES.length + 120);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  const progress = reduced ? 1 : Math.min(1, step / LINES.length);

  return (
    <motion.div
      className="boot"
      role="presentation"
      onClick={finish}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.28 } }}
    >
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      >
        <Monogram size={96} className="boot__mono" />
      </motion.div>
      <div className="boot__lines" aria-hidden="true">
        {LINES.slice(0, step).map((l, i) => (
          <motion.div
            key={l}
            className={`boot__line${i === step - 1 ? ' boot__line--on cursor-blink' : ''}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {l}
          </motion.div>
        ))}
      </div>
      <div className="boot__bar">
        <motion.div
          className="boot__bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: progress }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="boot__skip label">TAP TO SKIP</span>
    </motion.div>
  );
}
