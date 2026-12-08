#!/usr/bin/env node
/**
 * generate-icons.mjs — deterministic, dependency-free PWA art pipeline.
 *
 * Rasterises the "H // V-taper" monogram (two pillars + a V crossbar) and the
 * splash screens to PNG using nothing but Node's built-in zlib. Icons are
 * drawn at 4x supersampling and box-filtered down; splashes at 2x.
 *
 * Outputs into public/icons/:
 *   icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png,
 *   splash-1290x2796.png (iPhone 14 Pro Max), splash-750x1334.png (SE class)
 * favicon.svg is authored by hand next to these.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(OUT, { recursive: true });

/* ---------------------------------------------------------------- PNG core */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePNG(w, h, rgba) {
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------- tiny canvas */

function makeCanvas(w, h) {
  return { w, h, data: Buffer.alloc(w * h * 4) };
}

/** src-over blend of one pixel. a in 0..1. */
function blendPx(c, x, y, col, a) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= c.w || y >= c.h || a <= 0) return;
  const i = (y * c.w + x) * 4;
  const ia = Math.min(1, a);
  const da = c.data[i + 3] / 255;
  const oa = ia + da * (1 - ia);
  if (oa <= 0) return;
  c.data[i] = Math.round((col[0] * ia + c.data[i] * da * (1 - ia)) / oa);
  c.data[i + 1] = Math.round((col[1] * ia + c.data[i + 1] * da * (1 - ia)) / oa);
  c.data[i + 2] = Math.round((col[2] * ia + c.data[i + 2] * da * (1 - ia)) / oa);
  c.data[i + 3] = Math.round(oa * 255);
}

/** Axis-aligned rect fill, pixel-centre sampling. colorAt(t) t=0..1 vertical. */
function fillRect(c, x0, y0, x1, y1, colorAt, alpha = 1) {
  const xa = Math.max(0, Math.floor(x0));
  const xb = Math.min(c.w - 1, Math.ceil(x1) - 1);
  const ya = Math.max(0, Math.floor(y0));
  const yb = Math.min(c.h - 1, Math.ceil(y1) - 1);
  const span = y1 - y0 || 1;
  for (let y = ya; y <= yb; y++) {
    const t = Math.min(1, Math.max(0, (y + 0.5 - y0) / span));
    const col = colorAt(t);
    for (let x = xa; x <= xb; x++) blendPx(c, x, y, col, alpha);
  }
}

function inRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function fillRoundedRect(c, x0, y0, x1, y1, r, colorAt, alpha = 1) {
  const xa = Math.max(0, Math.floor(x0));
  const xb = Math.min(c.w - 1, Math.ceil(x1) - 1);
  const ya = Math.max(0, Math.floor(y0));
  const yb = Math.min(c.h - 1, Math.ceil(y1) - 1);
  const span = y1 - y0 || 1;
  for (let y = ya; y <= yb; y++) {
    const t = Math.min(1, Math.max(0, (y + 0.5 - y0) / span));
    const col = colorAt(t);
    for (let x = xa; x <= xb; x++) {
      if (inRoundedRect(x + 0.5, y + 0.5, x0, y0, x1, y1, r)) blendPx(c, x, y, col, alpha);
    }
  }
}

/** Even-odd point-in-polygon. */
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function fillPoly(c, pts, colorAt, alpha = 1) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const ya = Math.max(0, Math.floor(minY));
  const yb = Math.min(c.h - 1, Math.ceil(maxY));
  const xa = Math.max(0, Math.floor(minX));
  const xb = Math.min(c.w - 1, Math.ceil(maxX));
  const span = maxY - minY || 1;
  for (let y = ya; y <= yb; y++) {
    const t = Math.min(1, Math.max(0, (y + 0.5 - minY) / span));
    const col = colorAt(t);
    for (let x = xa; x <= xb; x++) {
      if (inPoly(pts, x + 0.5, y + 0.5)) blendPx(c, x, y, col, alpha);
    }
  }
}

/** Soft radial glow (pink halo behind the monogram). */
function radialGlow(c, cx, cy, radius, col, peakAlpha) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(c.w - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(c.h - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= radius) continue;
      const k = 1 - d / radius;
      blendPx(c, x, y, col, peakAlpha * k * k);
    }
  }
}

function lerpCol(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

const solid = (col) => () => col;
const PINK_HI = [255, 92, 160]; // #FF5CA0
const PINK = [255, 45, 120]; //  #FF2D78
const BG_TOP = [12, 12, 17]; // #0C0C11
const BG_BOT = [0, 0, 0];
const pinkGradient = (t) => lerpCol(PINK_HI, PINK, t);

/* ---------------------------------------------------------------- monogram */

/**
 * The H monogram: two pillars + a V crossbar (the V-taper).
 * Drawn in a `size`-wide box centred on (cx, cy).
 */
function drawMonogram(c, cx, cy, size, { glow = true } = {}) {
  const s = size;
  if (glow) {
    radialGlow(c, cx, cy, s * 0.62, PINK, 0.16);
    // dilated ghost of the shapes = cheap bloom
    const k = 1.16;
    const scalePt = (p) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k];
    fillRect(c, cx - 0.25 * s * k, cy - 0.35 * s * k, cx - 0.13 * s * k, cy + 0.35 * s * k, solid(PINK), 0.22);
    fillRect(c, cx + 0.13 * s * k, cy - 0.35 * s * k, cx + 0.25 * s * k, cy + 0.35 * s * k, solid(PINK), 0.22);
    fillPoly(
      c,
      [
        [cx - 0.21 * s, cy - 0.11 * s],
        [cx + 0.21 * s, cy - 0.11 * s],
        [cx + 0.21 * s, cy + 0.01 * s],
        [cx, cy + 0.19 * s],
        [cx - 0.21 * s, cy + 0.01 * s],
      ].map(scalePt),
      solid(PINK),
      0.22,
    );
  }
  // pillars
  fillRect(c, cx - 0.25 * s, cy - 0.35 * s, cx - 0.13 * s, cy + 0.35 * s, pinkGradient);
  fillRect(c, cx + 0.13 * s, cy - 0.35 * s, cx + 0.25 * s, cy + 0.35 * s, pinkGradient);
  // V crossbar
  fillPoly(
    c,
    [
      [cx - 0.21 * s, cy - 0.11 * s],
      [cx + 0.21 * s, cy - 0.11 * s],
      [cx + 0.21 * s, cy + 0.01 * s],
      [cx, cy + 0.19 * s],
      [cx - 0.21 * s, cy + 0.01 * s],
    ],
    pinkGradient,
  );
}

function drawAppIcon(size, { maskable = false } = {}) {
  const SS = 4;
  const c = makeCanvas(size * SS, size * SS);
  const W = size * SS;
  if (maskable) {
    // Full bleed — safe zone (center 80%) holds the monogram.
    fillRect(c, 0, 0, W, W, (t) => lerpCol(BG_TOP, BG_BOT, t));
    radialGlow(c, W / 2, W / 2, W * 0.42, PINK, 0.1);
    drawMonogram(c, W / 2, W / 2, W * 0.58, { glow: true });
  } else {
    // Rounded square + 1.5% hairline frame.
    const r = W * 0.22;
    fillRoundedRect(c, 0, 0, W, W, r, solid([23, 23, 28]));
    const inset = Math.max(2, W * 0.006);
    fillRoundedRect(c, inset, inset, W - inset, W - inset, Math.max(0, r - inset), (t) => lerpCol(BG_TOP, BG_BOT, t));
    drawMonogram(c, W / 2, W / 2, W * 0.72, { glow: true });
  }
  return downsample(c, SS);
}

function downsample(c, factor) {
  const w = c.w / factor;
  const h = c.h / factor;
  const out = makeCanvas(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const i = ((y * factor + dy) * c.w + (x * factor + dx)) * 4;
          const pa = c.data[i + 3] / 255;
          r += c.data[i] * pa;
          g += c.data[i + 1] * pa;
          b += c.data[i + 2] * pa;
          a += pa;
        }
      }
      const i = (y * w + x) * 4;
      if (a > 0) {
        out.data[i] = Math.round(r / a);
        out.data[i + 1] = Math.round(g / a);
        out.data[i + 2] = Math.round(b / a);
      }
      out.data[i + 3] = Math.round((a / (factor * factor)) * 255);
    }
  }
  return out;
}

/* ------------------------------------------------------------ pixel font 5x7 */

const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  "'": ['00100', '00100', '00100', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '01110', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

/** Centred pixel type. scale = px per font-pixel. Returns rendered width. */
function drawText(c, text, centerX, topY, scale, col, alpha = 1) {
  const advance = 6; // 5 px glyph + 1 px tracking
  const total = (text.length * advance - 1) * scale;
  let x = centerX - total / 2;
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === '1') {
          fillRect(c, x + gx * scale, topY + gy * scale, x + (gx + 1) * scale, topY + (gy + 1) * scale, solid(col), alpha);
        }
      }
    }
    x += advance * scale;
  }
  return total;
}

function textWidth(text, scale) {
  return (text.length * 6 - 1) * scale;
}

/* ----------------------------------------------------------------- splashes */

function drawSplash(w, h, { monoCy, monoSize, wordScale, subScale }) {
  const SS = 2;
  const c = makeCanvas(w * SS, h * SS);
  const W = w * SS;
  const H = h * SS;
  fillRect(c, 0, 0, W, H, (t) => lerpCol(BG_TOP, BG_BOT, t));
  // bottom maroon depth, very subtle
  fillRect(c, 0, H * 0.72, W, H, (t) => lerpCol([20, 4, 9], [8, 2, 5], t), 0.5);
  drawMonogram(c, W / 2, monoCy * SS, monoSize * SS, { glow: true });
  drawText(c, "HELL'S PARADISE", W / 2, (monoCy * SS + monoSize * SS * 0.75 + 70 * SS), wordScale, [244, 241, 242]);
  drawText(c, 'V-TAPER TERMINAL', W / 2, (monoCy * SS + monoSize * SS * 0.75 + 70 * SS) + 7 * wordScale + 34 * SS, subScale, [168, 154, 160]);
  // hairline + boot text
  const lineY = H - 220 * SS;
  fillRect(c, W / 2 - 130 * SS, lineY, W / 2 + 130 * SS, lineY + 2 * SS, solid(PINK), 0.55);
  drawText(c, 'INITIALIZING', W / 2, lineY + 40 * SS, Math.max(3, Math.round(subScale * 0.55)), [168, 154, 160], 0.7);
  return downsample(c, SS);
}

/* ------------------------------------------------------------------- output */

const files = [
  ['icon-192.png', encodePNG(192, 192, drawAppIcon(192).data)],
  ['icon-512.png', encodePNG(512, 512, drawAppIcon(512).data)],
  ['icon-maskable-512.png', encodePNG(512, 512, drawAppIcon(512, { maskable: true }).data)],
  ['apple-touch-icon.png', encodePNG(180, 180, drawAppIcon(180).data)],
  ['splash-1290x2796.png', encodePNG(1290, 2796, drawSplash(1290, 2796, { monoCy: 830, monoSize: 560, wordScale: 13, subScale: 8 }).data)],
  ['splash-750x1334.png', encodePNG(750, 1334, drawSplash(750, 1334, { monoCy: 400, monoSize: 320, wordScale: 8, subScale: 5 }).data)],
];

for (const [name, buf] of files) {
  writeFileSync(join(OUT, name), buf);
  console.log(`✓ ${name} (${(buf.length / 1024).toFixed(1)} KB)`);
}

// sanity: wordmark must fit the 750px splash
if (textWidth("HELL'S PARADISE", 8) > 750) throw new Error('wordmark overflows SE splash');
console.log('icons: all assets regenerated');
