import { memo, useState } from 'react';
import { motion } from 'framer-motion';
import type { CardioEntry } from '../data/types';
import { IconPlus, IconTrash } from './icons';

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

interface Props {
  entries: CardioEntry[];
  onChange: (entries: CardioEntry[]) => void;
}

/**
 * CC day: optional cardio log — type + minutes per entry. Minutes are a
 * conditioning metric, not volume; they sum into a session total.
 */
export const CardioCard = memo(function CardioCard({ entries, onChange }: Props): JSX.Element {
  const [type, setType] = useState('');
  const [minutes, setMinutes] = useState(20);

  const total = entries.reduce((acc, e) => acc + (Number.isFinite(e.minutes) ? e.minutes : 0), 0);

  const add = (): void => {
    const label = type.trim() || 'CARDIO';
    onChange([...entries, { type: label.slice(0, 30), minutes: Math.max(1, Math.round(minutes)) }]);
    setType('');
    setMinutes(20);
  };

  return (
    <motion.div
      className="glass glass--r28"
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
    >
      <div className="setting" style={{ gap: 12 }}>
        <div className="setting__head">
          <span className="label label--pink">CARDIO LOG // OPTIONAL</span>
          <span className="label">{total > 0 ? `${total} MIN TOTAL` : 'NO ENTRIES'}</span>
        </div>

        {entries.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            {entries.map((e, i) => (
              <motion.div
                key={`${e.type}-${i}`}
                className="hist-set"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={SPRING}
              >
                <span className="hist-set__ex">{e.type}</span>
                <span className="num" style={{ color: 'var(--day-hi, #FF8FA9)' }}>{e.minutes} MIN</span>
                <button className="icon-btn" style={{ minHeight: 36, minWidth: 36 }} aria-label={`delete ${e.type}`} onClick={() => onChange(entries.filter((_, k) => k !== i))}>
                  <IconTrash size={16} />
                </button>
              </motion.div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            className="stepper__input"
            style={{
              flex: 1,
              textAlign: 'left',
              padding: '10px 12px',
              border: '1px solid var(--hairline-soft)',
              borderRadius: 12,
              background: 'rgba(0,0,0,0.3)',
            }}
            placeholder="TYPE // INCLINE WALK…"
            value={type}
            maxLength={30}
            autoComplete="off"
            aria-label="cardio type"
            onChange={(ev) => setType(ev.target.value)}
          />
          <div style={{ width: 120 }}>
            <NumStepperSmall value={minutes} onChange={setMinutes} label="MIN" />
          </div>
          <motion.button
            className="icon-btn"
            style={{ border: '1px solid var(--hairline)', color: 'var(--day-hi, #FF8FA9)' }}
            whileTap={{ scale: 0.9 }}
            onClick={add}
            aria-label="add cardio entry"
          >
            <IconPlus size={20} />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
});

function NumStepperSmall({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }): JSX.Element {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button className="stepper__btn" style={{ width: 36 }} aria-label={`decrease ${label}`} onClick={() => onChange(Math.max(1, value - 5))}>
        −
      </button>
      <div className="stepper__value" style={{ padding: '4px 2px' }}>
        <span className="stepper__num" style={{ fontSize: 16 }}>{value}</span>
      </div>
      <button className="stepper__btn" style={{ width: 36 }} aria-label={`increase ${label}`} onClick={() => onChange(value + 5)}>
        +
      </button>
    </div>
  );
}
