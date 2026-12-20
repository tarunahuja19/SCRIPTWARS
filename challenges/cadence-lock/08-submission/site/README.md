# CadenceLock — Keystroke Rhythm Authenticator

A zero-dependency Vanilla HTML, CSS, and JavaScript keystroke-dynamics authenticator using the High Resolution Time API (`performance.now()`). It enrolls a user's typing rhythm across 3 consecutive repetitions, verifies live attempts against a configurable tolerance slider, blocks clipboard pastes/drops, displays expected vs. actual cadence bars per key pair, and ships **both** optional bonuses (**Normalized Rhythm Mode** and **Last-5 Attempt History**).

Styled as a **Cozy Light Mist** widescreen typing studio — full-width 2-column horizontal layout (`max-width: 1680px`), soft mist gray (`#ECECEA`) with subtle pure-CSS ambient floating bokeh/shapes (`prefers-reduced-motion` respected), warm ivory rounded cards (`#FAF9F6`), dashed pebble wells (`#F3F2EE` / `#84857E`), charcoal ink (`#2E2F2C`), enlarged offline-safe cute rounded typography (`Arial Rounded MT Bold` & `Century Gothic`, zero CDN fonts), cute zero-dependency **Web Audio API** typing sounds (`js/sound.js`, toggleable & muted safely), plus gentle sage unlock (`#2A7254` / `#E6F3EC`), honey expected bars (`#7A5612` / `#F8F1DC`), and rose denial (`#B03A52` / `#FBECEF`).

![CadenceLock cozy light enrollment screen mid-typing with live ghost preview and paste-blocked banner](docs/screenshots/enroll-cozy.png)

![CadenceLock unlocked verdict with matching sage cadence bars and Attempt History](docs/screenshots/enrolled-cadence.png)

![CadenceLock denied verdict in Strict ms mode on a 2x slower attempt showing rose drift bars and 2 logged attempts](docs/screenshots/denied-history.png)

## Features
- **3-Repetition Enrollment (`js/engine.js`, `js/storage.js`):** Averages inter-key flight times across 3 consecutive passphrase entries using `performance.now()` and saves the validated profile to `localStorage` (`cadencelock.v1.profile`).
- **Strict Input Hygiene:** Blocks `paste`, `drop`, and `beforeinput` (`insertFromPaste` / `insertFromDrop`) on both enrollment and verification inputs; ignores `event.repeat`, modifier/non-printable keys, and IME composition frames; keeps timestamps synchronized across `Backspace`, `Delete`, selection deletes, and autofill resync.
- **Live Visual Cadence Bar:** Paired hollow honey Expected bars vs. filled sage/rose Actual bars per character transition (`t→e`, `e→m`, ...).
- **Live Ghost Character Preview (`renderGhostPreview` in `js/app.js`):** Renders typed/mismatched/active caret characters using pure `createElement('span')` and `textContent` (zero `innerHTML`) inside the rounded typing well.
- **Cute Web Audio Typing Sound (`js/sound.js`):** Soft pentatonic mechanical key pops, deeper space thock, gentle backspace boop, and rep/unlock/denied chimes synthesized purely via the built-in Web Audio API (zero external audio files or libraries), triggered strictly *after* `performance.now()` capture so timing accuracy is never affected. Includes a persistent `sound on` / `sound off` header toggle (`cadencelock.v1.sound`).
- **Configurable Tolerance Slider (Live Re-score):** Adjusting the slider (`±10%` to `±80%`, default `±35%`) dynamically moves `threshold = 100 - tolerance` and immediately re-evaluates the latest attempt.
- **Bonus #9 — Scoring Mode Toggle:** Switch live between **Strict ms** (raw millisecond differences) and **Normalized** (relative proportion ratios, canceling overall typing speed while preserving rhythm).
- **Bonus #10 — Attempt History (Last 5):** Persists the last 5 unlock attempts (`timestamp`, `mode`, `score%`, `threshold%`, `verdict`) in `localStorage` (`cadencelock.v1.history`).

## Similarity Algorithm (`js/engine.js`)
```js
function getIntervals(timestamps) {
  const deltas = [];
  for (let i = 1; i < timestamps.length; i += 1) {
    const diff = timestamps[i] - timestamps[i - 1];
    deltas.push(Math.max(0, Number(diff.toFixed(2))));
  }
  return deltas;
}

// Per-interval relative error & similarity score (0..100%)
const relErr = Math.abs(act - exp) / Math.max(exp, eps);
const pairScore = Math.max(0, 1 - relErr) * 100;
const score = Number((totalScore / expVec.length).toFixed(1));
const threshold = Number((100 - tol).toFixed(1));
const granted = score >= threshold;
```
- In **Strict ms** mode (`eps = 1`), `expVec = expected` and `actVec = actual` (raw milliseconds).
- In **Normalized** mode (`eps = 1e-6`), both vectors are divided by their own total duration (`normalizeIntervals`), so typing the exact same rhythm twice as slowly still scores `100.0%`.

## Question 01 — 5 Letters, 2 Backspaces, Held Shift + Capital Letter
`createKeystrokeTracker()` (`js/engine.js`) maintains a parallel `entries` array of `{ char, ts }` objects whose indices always mirror `input.value`. Inside `recordKeydown(event, selectionStart, selectionEnd, nowMs)`:

1. **Type 5 letters (`h`, `e`, `l`, `x`, `y`):** Each printable single-character `keydown` (`key.length === 1`, `!ctrlKey`, `!metaKey`, `!altKey`, `!repeat`) splices `{ char: key, ts: performance.now() }` at `selectionStart` → `entries.length === 5`.
2. **Hit `Backspace` twice:** The `if (key === 'Backspace')` branch splices `entries.splice(start - 1, 1)` (or `entries.splice(start, end - start)` for a highlighted range) → `entries.length === 3`, removing both `'y'` and `'x'` timestamps cleanly.
3. **Hold `Shift` for a capital letter:** The initial `Shift` press fails `key.length !== 1` (`action: 'ignored-modifier'`), and every auto-repeated `Shift` event is dropped at the top by `if (event.repeat) return { action: 'ignored-repeat' }` — zero timestamps are pushed.
4. **Press `'L'`:** Recorded as `{ char: 'L', ts: performance.now() }` → `entries.length === 4` matching `'helL'` exactly. As a final guard, `syncWithValue(inputEl.value)` runs on every `input` event to reset cleanly if autofill or unexpected edits ever desync text and timestamps.

## Question 02 — Exact Score for `200ms` Saved vs `300ms` Typed & Tolerance Slider
In `scoreIntervals([200], [300], tolerancePct, 'strict')` (`js/engine.js`):
- `relErr = |300 - 200| / max(200, 1) = 100 / 200 = 0.50`
- `pairScore = max(0, 1 - 0.50) * 100 = 50.0%`
- **`score = 50.0%`** (exact and **unchanged** by the slider).

What **changes** when you drag the tolerance slider (`10%`–`80%`, default `35%`) is the **pass threshold** (`threshold = 100 - tolerancePct`):
- At default `±35%` tolerance (`threshold = 65%`): `50.0 < 65` → **`DENIED`**.
- At `±50%` tolerance (`threshold = 50%`): `50.0 >= 50` → **`UNLOCKED`**.
- At `±60%` tolerance (`threshold = 40%`): `50.0 >= 40` → **`UNLOCKED`**.

Dragging the slider calls `updateTolerance()` → `evaluateAttempt(false)` (`js/app.js`), flipping the verdict banner and per-pair sage/rose bar coloring live without adding a duplicate entry to Attempt History.

## Running Locally & Tests
Open `index.html` directly in any browser (works cleanly over `file://`), or serve `src/` over localhost.

From `challenges/cadence-lock/`:
```powershell
node --test tests/cadence-lock.test.cjs
```

## Deployment
Pure static site with zero build step. Publish `src/` (or `../08-submission/site/`) to Vercel, Netlify Drop, or GitHub Pages — see `../08-submission/DEPLOY.md`. No live URL is fabricated here; deploy with your own hosting account.
