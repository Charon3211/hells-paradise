import { memo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { RecoveryItem } from '../logic/settings';
import { IconCheck } from './icons';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

interface Props {
  date: string;
  items: RecoveryItem[];
  checked: string[];
  onToggle: (itemId: string) => void;
}

/**
 * RST day: recovery checklist. Checked state persists per date; a satisfying
 * spring check + pink sweep; all-done flips to "RECOVERY COMPLETE".
 */
export const RecoveryCard = memo(function RecoveryCard({ date, items, checked, onToggle }: Props): JSX.Element {
  const complete = items.length > 0 && items.every((it) => checked.includes(it.id));
  const doneCount = items.filter((it) => checked.includes(it.id)).length;

  return (
    <motion.div
      className="glass glass--r28"
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
    >
      <span className="glow-layer" style={{ opacity: complete ? 1 : 0 }} />
      <div className="setting" style={{ gap: 12 }}>
        <div className="setting__head">
          <span className="label label--pink">RECOVERY PROTOCOL</span>
          <span className="label">{`${doneCount}/${items.length}`}</span>
        </div>

        <AnimatePresence initial={false}>
          {complete && (
            <motion.div
              key="complete"
              className="glass glass--r20"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={SPRING}
              style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}
              role="status"
            >
              <IconCheck size={22} color="var(--day-hi, #FF5CA0)" />
              <span className="title" style={{ fontSize: '1.2rem', color: 'var(--day-hi, #FF5CA0)' }}>
                RECOVERY COMPLETE
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="stack" style={{ gap: 8 }}>
          {items.map((item, i) => {
            const on = checked.includes(item.id);
            return (
              <motion.button
                key={item.id}
                type="button"
                className={`rcl-item${on ? ' rcl-item--done' : ''}`}
                onClick={() => onToggle(item.id)}
                role="checkbox"
                aria-checked={on}
                aria-label={item.label}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 30, delay: i * 0.05 }}
                whileTap={{ scale: 0.98 }}
              >
                <motion.span className="rcl-item__box" whileTap={{ scale: 0.88 }} transition={SPRING}>
                  {on && (
                    <motion.span
                      initial={{ scale: 0, rotate: -30 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={SPRING}
                      style={{ display: 'flex' }}
                    >
                      <IconCheck size={20} />
                    </motion.span>
                  )}
                </motion.span>
                <span className="rcl-item__label">{item.label}</span>
                {on && (
                  <motion.span
                    key={`${date}-${item.id}`}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      overflow: 'hidden',
                      background: 'linear-gradient(105deg, transparent 30%, rgba(255,45,120,0.22) 50%, transparent 70%)',
                    }}
                    initial={{ x: '-100%' }}
                    animate={{ x: '100%' }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
              </motion.button>
            );
          })}
        </div>
        <span className="label" style={{ color: 'var(--text-low)' }}>
          RST // {date} · CHECKS PERSIST PER DAY
        </span>
      </div>
    </motion.div>
  );
});
