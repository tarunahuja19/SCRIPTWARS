# 06 — Test Report (`challenges/cadence-lock/`)

## Automated Verification
- **`node --check`** on `src/js/app.js` and `tests/cadence-lock.test.cjs` after Cozy Light Mist redesign (plus prior checks on unchanged `engine.js` and `storage.js`): **4/4 exit `0`**.
- **`node --test challenges/cadence-lock/tests/cadence-lock.test.cjs`**: **7/7 PASS** (`0` fail, `0` skipped, `200.9ms`):
  1. `getIntervals` & `averageIntervals` exact deltas and 3-rep mean.
  2. Q02 exact score: `200ms` saved vs `300ms` typed = `50.0%`, Denied at `±35%` (`65%`), Unlocked at `±50%` (`50%`) and `±60%` (`40%`).
  3. Normalized Rhythm Mode (`#9` bonus) scores 2× slower identical cadence ratio at `100.0%` (while Strict ms scores `0.0%`).
  4. Q01 tracker: 5 letters, 2 Backspaces, held `Shift` + repeat, capital `'L'` + repeat stays strictly synced (`'helL'`, `[100, 100, 750]`), selection range delete & clear.
  5. `localStorage` persistence: profile validation, history cap at 5, `QuotaExceededError` fallback.
  6. Static hygiene: zero external URLs/CDNs/fonts, semantic `<main>`/`<section>`/`<form>`/`<output>`, `performance.now()` used (zero `Date.now()`), zero unsafe sinks, zero `console.*`.
  7. Cozy Light Mist WCAG 2.1 AA contrast across 17 rendered color pairs (text `>= 4.5:1` including `--ghost: #656760` on `#F3F2EE` and `#FAF9F6`, borders `>= 3.0:1`).

## Live Headless Chrome CDP Verification (`http://127.0.0.1` + `480×800` + `file://`)
- Paste blocking triggered inline honey banner and incremented `blockedPastes: 1`.
- 3-rep enrollment of `"tempo"` with real Backspace correction on Rep 1 produced `expected: [102.6, 194.93, 135.13, 160.03]`.
- Matching cadence attempt → **`93.4%` (`UNLOCKED — RHYTHM MATCH`)**.
- 2× slower proportional attempt → **`18.4%` (`DENIED — RHYTHM MISMATCH`)** in Strict ms mode.
- Clicking **normalized** live flipped the exact same attempt to **`90.5%` (`UNLOCKED — RHYTHM MATCH`)**.
- Reload preserved `hasProfile: true` and `historyCount: 2`.
- Narrow `480×800` check: `scrollW: 465 <= innerW: 480` (zero horizontal overflow).
- Direct `file://` load clean (`0` errors).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `enroll-cozy.png`, `enrolled-cadence.png`, and `denied-history.png` confirmed soft Cozy Light Mist palette, cute rounded local typography (no blocky pixel font), crisp ghost preview highlighting, clean pill cadence bars, balanced Attempt History spacing, and zero clipping/overlap.

## Unverified Aspects
- Non-Chromium browsers (Firefox/Safari) and physical OS IME / touchscreen typing.
- Live HTTPS deployment URL (pending user deploy).
