import { describe, expect, it } from 'vitest';
import { clampWeight, formatVolume, formatWeight, kgToLb, lbToKg, stepFor, toDisplay, trimNum, unitLabel } from './units';

describe('units', () => {
  it('round-trips kg ↔ lb within rounding tolerance', () => {
    for (const kg of [0, 20, 82.5, 100, 140.25]) {
      expect(Math.abs(lbToKg(kgToLb(kg)) - kg)).toBeLessThanOrEqual(0.02);
    }
  });

  it('conversions are exact at known points', () => {
    expect(kgToLb(0)).toBe(0);
    expect(lbToKg(220.46)).toBeCloseTo(100, 1);
    expect(toDisplay(100, 'lb')).toBeCloseTo(220.5, 0);
    expect(toDisplay(82.5, 'kg')).toBe(82.5);
  });

  it('steppers step 2.5 kg in kg mode and 5 lb in lb mode', () => {
    expect(stepFor('kg')).toBe(2.5);
    expect(stepFor('lb')).toBeCloseTo(5 / 2.2046226218, 2);
  });

  it('formats weights without trailing zeros, volumes with separators', () => {
    expect(formatWeight(80, 'kg')).toBe('80');
    expect(formatWeight(82.5, 'kg')).toBe('82.5');
    expect(formatWeight(0, 'kg')).toBe('0');
    expect(formatVolume(12500, 'kg')).toBe('12,500');
    expect(formatVolume(12500, 'lb')).toBe('27,558');
    expect(trimNum(3.0)).toBe('3');
    expect(trimNum(3.5)).toBe('3.5');
  });

  it('clamps and never returns negative weights', () => {
    expect(clampWeight(-5)).toBe(0);
    expect(clampWeight(82.456)).toBe(82.46);
    expect(unitLabel('kg')).toBe('KG');
    expect(unitLabel('lb')).toBe('LB');
  });
});
