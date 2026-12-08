# HELL'S PARADISE // V-TAPER TERMINAL

A premium, offline-first personal gym-tracking PWA for one lifter (built for an
iPhone 14 Pro Max, 430×932 CSS px, portrait, Dynamic Island + home indicator).
Black-metal gym terminal meets luxury sports tech: pitch-black glass surfaces,
maroon depth, one hot-pink accent, mono terminal labels, spring physics
everywhere, and a glossy 3D progress ring that loads after the app is already
usable.

**Stack** — Vite + React 18 + TypeScript (strict) · Framer Motion · Three.js via
@react-three/fiber + drei (lazy chunk) · Dexie (IndexedDB) + zustand ·
vite-plugin-pwa (Workbox, precache-everything, autoUpdate) · custom SVG charts ·
self-hosted fonts (@fontsource: Big Shoulders Display + JetBrains Mono) · Vitest
+ React Testing Library.

---

## Quick start

```bash
npm install
npm run dev        # local dev server (serves under /hells-paradise/)
npm test           # vitest — data, PR, timer, autofill, backup, component tests
npm run build      # tsc -b && vite build (regenerates icons first)
npm run preview    # serve the production build
npm run contrast   # WCAG AA audit of the design tokens (fails the build in CI)
npm run icons      # regenerate PWA icons + splash PNGs (pure Node, no deps)
```

Requirements: Node 18+ (built on 20). No other tooling.

## Deploy to GitHub Pages (step by step)

1. **Create the repo** — name it exactly `hells-paradise` (the Vite `base`,
   manifest `start_url`/`scope`, and `404.html` all default to
   `/hells-paradise/`). Push this folder as the `main` branch:
   ```bash
   git init -b main
   git add -A
   git commit -m "HELL'S PARADISE // initial commit"
   git remote add origin git@github.com:<you>/hells-paradise.git
   git push -u origin main
   ```
   > Different repo name? Change `base` in `vite.config.ts` (one line, plus the
   > `id`/`start_url`/`scope` derived from it — they're computed from `base`
   > automatically) and the redirect base in `404.html`. CI overrides the base
   > with `PUBLIC_BASE=/<repo-name>` automatically, so you only need the local
   > edit for `npm run dev`/`preview` parity.
2. **Enable Pages via GitHub Actions** — repo → Settings → Pages →
   *Source: GitHub Actions* (not "Deploy from a branch").
3. **Push** (done above). The workflow `.github/workflows/deploy.yml` runs:
   `npm ci` → `npm test` → contrast audit → build → upload → deploy.
   Watch it under the *Actions* tab (~2 min).
4. **Open the URL** — `https://<you>.github.io/hells-paradise/` in Safari on
   your iPhone.
5. **Install** — Safari *Share* button → **Add to Home Screen** → confirm.
   Launch from the home screen: standalone, black splash, offline.
6. First run shows the boot sequence once per cold start, then Today's session.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with the PWA plugin in dev-off mode |
| `npm test` / `npm run test:watch` | Vitest once / watch mode (84 tests) |
| `npm run icons` | Rasterises the H-monogram → icons + splash PNGs (`scripts/generate-icons.mjs`, pure Node + zlib, deterministic) |
| `npm run contrast` | WCAG AA gate over every token pair used for text (`scripts/check-contrast.mjs`, exit 1 on failure) |
| `npm run build` | `prebuild` regenerates icons, `tsc -b` typechecks, `vite build` emits `dist/` + service worker + manifest |

## Architecture

```
src/
├── main.tsx            entry: fonts, styles, StrictMode, ErrorBoundary
├── App.tsx             shell: tab transitions, detail layer (swipe-back),
│                       boot gate, rest timer, toasts, PR celebration
├── routes.ts           tab keys + path→tab mapping
├── data/
│   ├── types.ts        domain types (SplitId, SetRow, SessionRow, PRRecord…)
│   ├── exercises.ts    THE catalog: exercises, splits, superset pairing,
│   │                   per-day accents, muscle→volume buckets, splitGroups()
│   └── schedule.ts     Mon LEG | Tue UPR | Wed LWR | Thu PSH | Fri RST | Sat PUL | Sun CC
├── db/db.ts            Dexie schema, versioned migrations (v1 → v2)
├── logic/              pure, fully unit-tested:
│   ├── pr.ts           Epley e1RM, weight/rep/duration PR detection, session-volume PR
│   ├── volume.ts       set/session volume, weekly buckets, streak, heatmap grid
│   ├── timer.ts        timestamp-based rest timer state machine (no setInterval)
│   ├── autofill.ts     "last session's matching set" ghost/autofill
│   ├── units.ts        kg/lb conversion (stored kg, displayed per settings)
│   ├── dates.ts        local YYYY-MM-DD helpers, week starts Monday
│   ├── settings.ts     localStorage-backed settings with defensive merge
│   └── backup.ts       export/import + full validation (schema version, row shape)
├── services/session.ts every write path: logSet (PR detect), finish, delete,
│                        recovery checklist, cardio, bodyweight
├── state/              zustand stores (UI/toasts/celebrations/timer, settings)
├── hooks/              useKeyboardSafe (visualViewport), usePWARegistration
├── effects/capabilities.ts  chime (WebAudio), wake lock, WebGL probe,
│                             navigator.storage.persist helpers
├── components/         Stepper (+ RollingNumber odometer), ExerciseCard,
│                       SupersetCard (A/B bracket), RecoveryCard, CardioCard,
│                       HeroCard (2D ring ↔ lazy 3D crossfade), RestTimer,
│                       PRCelebration, TabBar, Boot, Sheet/Confirm, Toasts,
│                       charts/ (LineChart, VolumeBars, Heatmap), icons
├── screens/            Today, Plan, Progress (trends/history/body),
│                       PRs, Settings, ExerciseDetail
├── three/Hero3D.tsx    the lazy 3D chunk (single <Canvas>)
└── styles/             tokens.css, base.css, components.css
```

### Data schema (Dexie / IndexedDB `hells-paradise`, schema v2)

| Table | Key | Fields |
| --- | --- | --- |
| `sessions` | `++id`, idx `date`, `splitId` | `date` (local YYYY-MM-DD), `splitId`, `startedAt` (epoch ms), `finishedAt?`, `prsHit?` (PRRecord[] log of moments), `cardio?` ({type, minutes}[]) |
| `sets` | `++id`, idx `sessionId`, `exerciseId`, `date` | `sessionId`, `exerciseId`, `date` (denormalised in v2), `index` (0-based within session+exercise; superset A/B share an index), `weightKg` (always kg), `reps?`, `seconds?`, `rpe?`, `warmup`, `createdAt` |
| `bodyweight` | `++id`, idx `date` | `date`, `weightKg`, `createdAt` |
| `recovery` | `date` | `checked` (item ids) |
| `meta` | `key` | misc keyed values |

**Migrations** — v1 shipped sessions/sets/meta; v2 added the `sets.date` index,
`bodyweight` and `recovery` tables, and backfills `sets.date` from its session
in the upgrade transaction. Future bumps append `this.version(n).stores(...).upgrade(...)`
so installed data survives updates.

**Identity rules** — a set belongs to a session; a session is one `(date,
splitId)`. Exercise identity is the `exerciseId`: Incline Press logged under PSH
and under UPR shares one PR history and one progression chart, while each
session still records which split it was trained under. Swapping today's split
just selects/creates another session for that date — history is never rewritten.

### PR engine

- **Weight PR** — heaviest working-set weight (bodyweight movements: added weight).
- **e1RM PR** — Epley `w × (1 + reps/30)`, tracked for weight-reps and
  bodyweight (with added weight) exercises.
- **Rep PR at a given weight** — most reps at an exact previously-lifted weight
  (a brand-new weight earns weight/e1RM PRs, not a fake rep PR).
- **Duration PR** — longest timed hold (Plank, Vacuum).
- **Session volume PR** — biggest total working volume in one session, compared
  **within the same split** (cross-split totals aren't comparable).
- Warm-up sets never earn PRs. The board recomputes records live from raw sets,
  so edits/deletes are reflected immediately; `prsHit` on a session is just the
  log of moments for the summary/history chips.

### Volume semantics

Working sets only (warm-ups excluded). Timed holds carry no volume. Bodyweight
movements contribute their **added** weight (stable regardless of the
bodyweight log). Cardio minutes are logged but never counted as volume.

### Rest timer (the important bit)

The timer stores an **absolute end time** (`endsAt`, epoch ms) and derives the
remaining time from `Date.now()` on every `requestAnimationFrame`. There is no
accumulating tick and no `setInterval`, so a locked phone, a backgrounded tab,
or fully-stopped rAF cannot drift it: the next frame reconciles instantly
(verified by unit + component tests, including the 60-seconds-hidden case).
The ring and clock are written imperatively (zero re-renders per frame). Pausing
captures the remaining value; resuming re-anchors to `now`.

### Backup format

```jsonc
{
  "format": "hells-paradise-backup",
  "schemaVersion": 1,                    // reject ≠ 1 (wrong-version = error)
  "exportedAt": "2026-12-08T…Z",
  "data": {
    "sessions": [ /* SessionRow */ ],
    "sets": [ /* SetRow — ids preserved so set→session refs stay intact */ ],
    "bodyweight": [ /* BodyweightRow */ ],
    "recovery": [ /* RecoveryRow */ ],
    "settings": { /* settings snapshot */ }
  }
}
```

Import validates **everything before a single row is written**: JSON parses,
format marker, schema version, array sections, date formats, known splitIds /
exerciseIds, set→session referential integrity, numeric ranges — then restores
inside one Dexie transaction (all-or-nothing). The Settings screen keeps a
"last backup X days ago" reminder (banner chip at 7+ days).

### 3D chunk

`src/three/Hero3D.tsx` is lazy-loaded (warmed on idle ~0.9 s after first paint).
The app is fully usable before/without it; the hero crossfades from the 2D SVG
ring when the chunk lands. It degrades to the 2D ring automatically when
WebGL is unavailable or `prefers-reduced-motion` is set. One `<Canvas>` for the
whole app; dpr capped at [1, 2]; frameloop drops to `demand` when the document
is hidden; the PR burst (90 instanced particles + ring shockwave) rides the
same canvas; geometry/materials are disposed on unmount. Parallax tilt comes
from drag on the hero card (device-motion only with granted permission —
toggle in Settings, iOS shows the permission prompt).

### iOS specifics

- `100dvh` fixed shell, one scroll container per page,
  `overscroll-behavior: none` (no rubber-band), `-webkit-tap-highlight-color`
  transparent, `user-select: none` on chrome (inputs selectable).
- All inputs ≥ 16px with `inputmode="decimal"` — iOS never zooms.
- Keyboard: the shell tracks `visualViewport` and lifts floating UI via a
  `--kb-inset` CSS variable; layout height never changes (no jump).
- `navigator.storage.persist()` is requested after finishing a workout
  (idempotent; status visible in Settings).
- Wake Lock while a session is live (feature-detected, silent failure,
  re-acquired on visibility).
- Rest-complete chime is synthesised with WebAudio (no audio files, no
  `navigator.vibrate` — iOS Safari has none).
- SW precaches every asset (≈1.5 MB incl. the lazy 3D chunk and splash PNGs),
  so airplane mode works end-to-end; an update surfaces a toast, never a
  mid-workout reload.

## Testing

84 tests, `vitest` + RTL + `fake-indexeddb`:

- `src/data/catalog.test.ts` — the exact exercise list for all 7 splits, the
  weekly schedule, shared exerciseIds across splits, superset A/B pairing,
  exercise types.
- `src/logic/pr.test.ts` — Epley, weight/e1rm/rep/duration PRs, ties, warm-up
  exclusion, cross-split aggregation, session-volume PR.
- `src/logic/timer.test.ts` — the timestamp contract incl. the hidden-60s case,
  adjust/skip/pause/resume, ring fraction, clock format.
- `src/logic/volume.test.ts` — volume rules, weekly buckets, streak,
  sessions/week, heatmap levels.
- `src/logic/autofill.test.ts` — last-session selection, index ghosts,
  current-session exclusion.
- `src/logic/backup.test.ts` — export shape, roundtrip with preserved ids,
  rejection of malformed / wrong-version / referentially-broken files.
- `src/db/db.test.ts` — schema v2 tables, one-session-per-(date,split),
  immediate set persistence, PR append, cascade deletes.
- `src/components/RestTimer.test.tsx` — countdown behavior with a manual rAF
  harness (frames at arbitrary times, no frame for 60 s, single completion).
- `src/components/Stepper.test.tsx` — kg/lb stepping, clamping, tap-to-type.

## Performance

Initial JS ≈ 152 KB gzipped (react-vendor + app; the 3D chunk is lazy and
separate at ≈ 240 KB gz). Fonts: latin subsets only. Memoized list rows,
custom SVG charts (no chart lib), imperative timer painting, debounced nothing
by necessity (sets persist on check, not on keystroke).

## Known iOS limitations

- **Storage eviction if not installed**: in Safari (not installed to the home
  screen), IndexedDB/localStorage can be evicted after ~7 days of disuse
  (ITP). Installing to the home screen + `storage.persist()` (requested
  automatically after your first workout) largely shields the data — but keep
  the one-tap JSON backup habit anyway.
- **No background push / timers**: no server, no push notifications; the rest
  timer only renders while the app is visible (it stays *correct* across
  locks, it just doesn't tick while hidden).
- **No vibrate API** on iOS Safari — completion uses a soft WebAudio chime +
  visual pulse only.
