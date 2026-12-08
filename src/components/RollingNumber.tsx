import { memo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { trimNum } from '../logic/units';

/**
 * Odometer: each digit slides vertically on change (transform only).
 * Handles a decimal point and an optional unit suffix.
 */
interface Props {
  value: number;
  className?: string;
  decimals?: 0 | 1;
}

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

export const RollingNumber = memo(function RollingNumber({ value, className, decimals = 1 }: Props) {
  const reduced = useReducedMotion();
  const text = decimals === 0 ? String(Math.round(value)) : trimNum(value);
  const chars = text.split('');
  return (
    <span className={className} style={{ display: 'inline-flex', alignItems: 'baseline' }}>
      {chars.map((ch, i) => {
        if (/\d/.test(ch)) {
          return (
            <span key={`${i}`} style={{ position: 'relative', display: 'inline-block', overflow: 'hidden' }}>
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={ch}
                  initial={reduced ? { opacity: 0 } : { y: '-70%', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reduced ? { opacity: 0 } : { y: '70%', opacity: 0 }}
                  transition={SPRING}
                  style={{ display: 'inline-block', fontVariantNumeric: 'tabular-nums' }}
                >
                  {ch}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        }
        return (
          <span key={`${i}-${ch}`} style={{ display: 'inline-block' }}>
            {ch}
          </span>
        );
      })}
    </span>
  );
});
