/** Unit conversion. Storage is always kg; display converts. */

export type Unit = 'kg' | 'lb';

export const LB_PER_KG = 2.2046226218;

export function kgToLb(kg: number): number {
  return round2(kg * LB_PER_KG);
}

export function lbToKg(lb: number): number {
  return round2(lb / LB_PER_KG);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Display value in the active unit (1 decimal max, trailing zero trimmed). */
export function toDisplay(kg: number, unit: Unit): number {
  const v = unit === 'kg' ? kg : kgToLb(kg);
  return Math.round(v * 10) / 10;
}

/** Stepper increment expressed in kg for the active unit: ±2.5 kg / ±5 lb. */
export function stepFor(unit: Unit): number {
  return unit === 'kg' ? 2.5 : round2(5 / LB_PER_KG);
}

/** '82.5' — no unit suffix, mono digits. */
export function formatWeight(kg: number, unit: Unit): string {
  const v = toDisplay(kg, unit);
  return trimNum(v);
}

/** '1,250' — volume totals, thousands separators. */
export function formatVolume(kg: number, unit: Unit): string {
  const v = Math.round(toDisplay(kg, unit));
  return v.toLocaleString('en-US');
}

export function unitLabel(unit: Unit): string {
  return unit === 'kg' ? 'KG' : 'LB';
}

export function trimNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const fixed = n.toFixed(1);
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
}

/** Snaps a stepper result to 0.01 kg and clamps to >= 0. */
export function clampWeight(kg: number): number {
  return Math.max(0, round2(kg));
}
