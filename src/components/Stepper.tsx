import { memo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { RollingNumber } from './RollingNumber';
import { IconMinus, IconPlus } from './icons';
import { clampWeight, toDisplay, trimNum, unitLabel, type Unit } from '../logic/units';/**
 * Thumb-friendly stepper: big − / + buttons (press-scale 0.94), rolling value,
 * and tap-to-type via the numeric keypad (`inputmode="decimal"`, 16px+ so iOS
 * never zooms). Weight steppers operate in the display unit (±2.5 kg / ±5 lb)
 * and report kg.
 */
export interface StepperProps {
  label: string;
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  decimals?: 0 | 1;
  suffix?: string;
  /** 'kg-value' — weight semantics (unit conversion); 'plain' — reps/seconds/RPE. */
  mode?: 'kg-value' | 'plain';
  unit?: Unit;
  ariaLabel?: string;
}

export const Stepper = memo(function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = 9999,
  decimals = 1,
  suffix,
  mode = 'plain',
  unit = 'kg',
  ariaLabel,
}: StepperProps) {
  const reduced = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isWeight = mode === 'kg-value';
  // weight steppers operate in DISPLAY units: ±2.5 kg / ±5 lb
  const resolvedStep = step ?? (isWeight ? (unit === 'kg' ? 2.5 : 5) : 1);
  const display = isWeight ? toDisplay(value, unit) : value;
  const unitText = isWeight ? unitLabel(unit) : (suffix ?? '');
  const minBound = (): number => (isWeight ? toDisplay(min, unit) : min);

  const scale = { scale: reduced ? 1 : 0.94 };

  const clamp = (n: number): number => {
    const lo = isWeight ? toDisplay(min, unit) : min;
    const hi = isWeight ? toDisplay(max, unit) : max;
    return Math.min(hi, Math.max(lo, n));
  };
  const report = (displayValue: number): void => {
    onChange(isWeight ? fromDisplayToKg(displayValue, unit) : displayValue);
  };

  const bump = (dir: 1 | -1): void => {
    if (editing) return;
    report(clamp(round(display + dir * resolvedStep)));
  };

  const startEdit = (): void => {
    setDraft(decimals === 0 ? String(Math.round(display)) : trimNum(display));
    setEditing(true);
    // focus next tick so the input exists
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const commitEdit = (): void => {
    setEditing(false);
    const parsed = Number.parseFloat(draft.replace(',', '.'));
    if (Number.isFinite(parsed)) report(clamp(parsed));
  };

  return (
    <div className="stepper" role="group" aria-label={ariaLabel ?? label}>
      <motion.button
        type="button"
        className="stepper__btn"
        whileTap={scale}
        aria-label={`decrease ${ariaLabel ?? label}`}
        onClick={() => bump(-1)}
        disabled={display <= minBound()}
      >
        <IconMinus size={18} />
      </motion.button>
      <div className={`stepper__value${editing ? ' cursor-blink' : ''}`}>
        <span className="stepper__label">{label}</span>
        {editing ? (
          <input
            ref={inputRef}
            className="stepper__input"
            inputMode="decimal"
            type="text"
            autoComplete="off"
            value={draft}
            aria-label={`type ${ariaLabel ?? label}`}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9.,]/g, ''))}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        ) : (
          <button type="button" className="stepper__num" onClick={startEdit} aria-label={`edit ${ariaLabel ?? label}`}>
            <RollingNumber value={display} decimals={decimals} />
            {unitText && <span className="stepper__unit">{unitText}</span>}
          </button>
        )}
      </div>
      <motion.button
        type="button"
        className="stepper__btn"
        whileTap={scale}
        aria-label={`increase ${ariaLabel ?? label}`}
        onClick={() => bump(1)}
      >
        <IconPlus size={18} />
      </motion.button>
    </div>
  );
});

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

function fromDisplayToKg(display: number, unit: Unit): number {
  if (unit === 'kg') return clampWeight(display);
  return clampWeight(display / 2.2046226218);
}

/** Seconds stepper (±5s, integer). */
export const SecondsStepper = memo(function SecondsStepper(props: Omit<StepperProps, 'step' | 'decimals' | 'suffix' | 'mode' | 'unit'>) {
  return <Stepper {...props} step={5} decimals={0} suffix="S" />;
});

/** Reps stepper (±1, integer). */
export const RepsStepper = memo(function RepsStepper(props: Omit<StepperProps, 'step' | 'decimals' | 'suffix' | 'mode' | 'unit'>) {
  return <Stepper {...props} step={1} decimals={0} />;
});

/** RPE stepper (±0.5, 0–10). */
export const RpeStepper = memo(function RpeStepper(props: Omit<StepperProps, 'step' | 'decimals' | 'suffix' | 'mode' | 'unit'>) {
  return <Stepper {...props} step={0.5} decimals={1} max={10} suffix="RPE" />;
});
