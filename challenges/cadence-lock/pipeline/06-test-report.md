# 06 — Test Report (`challenges/cadence-lock/`)

## Automated Verification
- **`node --check`** on all 3 `src/js/*.js` files + `tests/cadence-lock.test.cjs`: **4/4 exit `0`**.
- **`node --test challenges/cadence-lock/tests/cadence-lock.test.cjs`**: **7/7 PASS** (`0` fail, `0` skipped, `126.1ms`):
  1. `getIntervals` & `averageIntervals` exact deltas and 3-rep mean.
  2. Q02 exact score: `200ms` saved vs `300ms` typed = `50.0%`, Denied at `±35%` (`65%`), Unlocked at `±50%` (`50%`) and `±60%` (`40%`).
  3. Normalized Rhythm Mode (`#9` bonus) scores 2× slower identical cadence ratio at `100.0%` (while Strict ms scores `0.0%`).
  4. Q01 tracker: 5 letters, 2 Backspaces, held `Shift` + repeat, capital `'L'` + repeat stays strictly synced (`'helL'`, `[100, 100, 750]`), selection range delete & clear.
  5. `localStorage` persistence: profile validation, history cap at 5, `QuotaExceededError` fallback.
  6. Static hygiene: zero external URLs/CDNs/fonts, semantic `<main>`/`<section>`/`<form>`/`<output>`, `performance.now()` used (zero `Date.now()`), zero unsafe sinks, zero `console.*`.
  7. WCAG 2.1 AA contrast across 14 rendered color pairs (text `>= 4.5:1`, borders `>= 3.0:1`).

## Live Headless Chrome CDP Verification (`http://127.0.0.1` + `480×800` + `file://`)
- Paste blocking triggered inline banner and incremented `blockedPastes: 1`.
- 3-rep enrollment of `"tempo"` with real Backspace correction on Rep 1 produced `expected: [104.73, 187.13, 132.03, 162.97]`.
- Matching cadence attempt → **`94.4%` (`UNLOCKED — RHYTHM MATCH`)**.
- 2× slower proportional attempt → **`17.9%` (`DENIED — RHYTHM MISMATCH`)** in Strict ms mode.
- Clicking **Normalized** live flipped the exact same attempt to **`90.9%` (`UNLOCKED — RHYTHM MATCH`)**.
- Reload preserved `hasProfile: true` and `historyCount: 2`.
- Narrow `480×800` check: `scrollW: 465 <= innerW: 480` (zero horizontal overflow).
- Direct `file://` load clean (`0` errors).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `enrolled-cadence.png` and `denied-history.png` confirmed crisp contrast, aligned layout, clear color+text verdicts, and legible cadence bars.

## Unverified Aspects
- Non-Chromium browsers (Firefox/Safari) and physical OS IME / touchscreen typing.
- Live HTTPS deployment URL (pending user deploy).
