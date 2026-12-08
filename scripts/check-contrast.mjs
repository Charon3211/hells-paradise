#!/usr/bin/env node
/**
 * check-contrast.mjs — WCAG AA gate for the design tokens.
 *
 * Text pairs must reach 4.5:1; pairs used only for large display numerals
 * (>= 24px) or non-text fills must reach 3:1. Decorative-only tokens are
 * reported but not gated (they never carry information on their own).
 * Exit code 1 if any gated pair fails, so CI can enforce it.
 */

function srgbToLinear(v) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function contrast(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const BG = '#07070A'; // surface behind glass cards
const BG_BLACK = '#000000';
const SURFACE = '#0D0D12';

/** [name, fg, bg, required ratio, note] */
const PAIRS = [
  // body + UI text
  ['text-hi on bg', '#F4F1F2', BG, 4.5, 'primary text'],
  ['text-mid on bg', '#A89AA0', BG, 4.5, 'secondary text'],
  ['text-mid on surface', '#A89AA0', SURFACE, 4.5, 'secondary text on glass'],
  ['text-hi on surface', '#F4F1F2', SURFACE, 4.5, 'primary text on glass'],
  ['pink-500 on black', '#FF2D78', BG_BLACK, 4.5, 'accent text'],
  ['pink-500 on bg', '#FF2D78', BG, 4.5, 'accent text'],
  ['pink-300 on bg', '#FF5CA0', BG, 4.5, 'accent text bright'],
  // per-day accents: hi = text-safe, base = fill/large-display only
  ['PSH hi on bg', '#FF5CA0', BG, 4.5, 'day text accent'],
  ['PUL hi on bg', '#F45FA8', BG, 4.5, 'day text accent'],
  ['LEG hi on bg', '#FF4D6D', BG, 4.5, 'day text accent'],
  ['UPR hi on bg', '#FF7AB0', BG, 4.5, 'day text accent'],
  ['LWR hi on bg', '#E0609E', BG, 4.5, 'day text accent'],
  ['CC hi on bg', '#FF8FA9', BG, 4.5, 'day text accent'],
  ['RST hi on bg', '#C98BA4', BG, 4.5, 'day text accent'],
  ['PSH base on bg', '#FF2D78', BG, 3.0, 'fill / large display only'],
  ['PUL base on bg', '#D6247F', BG, 3.0, 'fill / large display only'],
  ['LEG base on bg', '#C4154A', BG, 3.0, 'fill / large display only'],
  ['UPR base on bg', '#E4498B', BG, 3.0, 'fill / large display only'],
  ['LWR base on bg', '#B52258', BG, 3.0, 'fill / large display only'],
  ['CC base on bg', '#FF5C72', BG, 3.0, 'fill / large display only'],
  ['RST base on bg', '#A04258', BG, 3.0, 'fill / large display only'],
  // decorative (reported, never load-bearing)
  ['text-low on bg (decorative)', '#5E5258', BG, 0, 'disabled/ghost only — not gated'],
  ['maroon-700 on bg (decorative)', '#5C0A1E', BG, 0, 'surface depth only — not gated'],
];

let failures = 0;
console.log('WCAG contrast audit — HELL\'S PARADISE tokens\n');
for (const [name, fg, bg, need, note] of PAIRS) {
  const ratio = contrast(fg, bg);
  const pass = need === 0 ? true : ratio >= need;
  const tag = need === 0 ? 'INFO' : pass ? 'PASS' : 'FAIL';
  if (!pass) failures++;
  console.log(`${tag}  ${name.padEnd(36)} ${ratio.toFixed(2)}:1  (need ${need || '—'})  ${note}`);
}
if (failures > 0) {
  console.error(`\n${failures} gated pair(s) failed AA.`);
  process.exit(1);
}
console.log('\nAll gated pairs meet WCAG AA.');
