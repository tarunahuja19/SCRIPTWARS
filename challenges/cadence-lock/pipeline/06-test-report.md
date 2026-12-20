# 06 — Test Report (`challenges/cadence-lock/`)

## Automated Verification
- **`node --check`** on `src/js/sound.js`, `src/js/app.js`, and `tests/cadence-lock.test.cjs` (plus unchanged `engine.js` and `storage.js`): **5/5 exit `0`**.
- **`node --test challenges/cadence-lock/tests/cadence-lock.test.cjs`**: **8/8 PASS** (`0` fail, `0` skipped, `191.4ms`):
  1. `getIntervals` & `averageIntervals` exact deltas and 3-rep mean.
  2. Q02 exact score: `200ms` saved vs `300ms` typed = `50.0%`, Denied at `±35%` (`65%`), Unlocked at `±50%` (`50%`) and `±60%` (`40%`).
  3. Normalized Rhythm Mode (`#9` bonus) scores 2× slower identical cadence ratio at `100.0%` (while Strict ms scores `0.0%`).
  4. Q01 tracker: 5 letters, 2 Backspaces, held `Shift` + repeat, capital `'L'` + repeat stays strictly synced (`'helL'`, `[100, 100, 750]`), selection range delete & clear.
  5. `localStorage` persistence: profile validation, history cap at 5, `QuotaExceededError` fallback.
  6. Static hygiene across all 6 source files (incl. `js/sound.js`): zero external URLs/CDNs/fonts, semantic `<main>`/`<section>`/`<form>`/`<output>`, `performance.now()` used (zero `Date.now()`), zero unsafe sinks, zero `console.*`.
  7. Warm Stationery Oat WCAG 2.1 AA contrast across 18 rendered color pairs (blueberry match `6.81:1`, caramel drift `5.90:1`, lavender alert `7.57:1`, borders `>= 3.49:1`).
  8. `Sound` module preference toggle & safe no-`AudioContext` behavior.

## Live Headless Chrome CDP Verification (`1440×820` + `480×800` + `file://`)
- Paste blocking triggered lavender dashed sticker banner and incremented `blockedPastes: 1`.
- 3-rep enrollment of `"tempo"` with real Backspace correction on Rep 1 produced `expected: [97.7, 190.8, 126.37, 156.53]`.
- Matching cadence attempt → **`93.8%` (`UNLOCKED — RHYTHM MATCH`)**.
- 2× slower proportional attempt → **`10.5%` (`DENIED — RHYTHM MISMATCH`)** in Strict ms mode.
- Clicking **normalized** live flipped the exact same attempt to **`92.8%` (`UNLOCKED — RHYTHM MATCH`)**.
- Sound toggle button verified (`soundOff: false`, `soundOn: true`).
- Reset profile verified stale feedback cleared (`AFTER_RESET_FEEDBACK: ""`).
- Reload preserved `hasProfile: true` and `historyCount: 2`.
- Narrow `480×800` check: `scrollW: 465 <= innerW: 480` (zero horizontal overflow).
- Direct `file://` load clean (`0` errors).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `1440×820` `enroll-cozy.png`, `enrolled-cadence.png`, and `denied-history.png` confirmed zero green/red, crisp dot-grid notebook background with zero gradient banding, cute floating sparkles/clouds/keycaps, solid blueberry match vs. dashed/striped toasted caramel denial, lavender alert banner, balanced widescreen layout, and zero clipping/overlap.

## Unverified Aspects
- Non-Chromium browsers (Firefox/Safari) and physical OS IME / touchscreen typing.
- Live HTTPS deployment URL (pending user deploy).
