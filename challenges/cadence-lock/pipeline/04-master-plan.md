# 04 — Master Plan (Phase 2)

## 1. 100% Traceability (`RES-01..RES-05`, `IDEA-01..IDEA-09`)
- `RES-01 -> IDEA-01` | `RES-02 -> IDEA-01,06` | `RES-03 -> IDEA-02,03` | `RES-04 -> IDEA-05,06,07` | `RES-05 -> IDEA-04,08,09`. Zero orphans.

## 2. File Tree (`challenges/cadence-lock/`)
```
src/
  index.html          # Semantic <main>, <section>, <form>, <output>, inline SVG favicon
  styles.css          # Swiss Chronograph Navy & Brass tokens, cadence bars, reduced-motion
  README.md           # Exact-code Q01/Q02 answers, scoring algorithm docs, screenshots, deploy guide
  docs/screenshots/   # enrolled-cadence.png, denied-history.png
  js/
    engine.js         # Headless getIntervals, averageProfiles, normalizeIntervals, scoreIntervals, Tracker
    storage.js        # Validated localStorage profile & last-5 history persistence
    app.js            # DOM wiring, paste/drop/beforeinput guards, live cadence bars, live tolerance re-score
tests/
  cadence-lock.test.cjs
```

## 3. Exact Scoring Contract (`js/engine.js`)
- `getIntervals(timestamps)` -> `deltas[i - 1] = timestamps[i] - timestamps[i - 1]` (`SS-04` exact contract).
- `scoreIntervals(expected, actual, tolerancePct, mode)`:
  - If `mode === 'normalized'`, divide each array by its own sum (safe fallback when sum `<= 0`).
  - For each pair `i`: `relErr = Math.abs(act - exp) / Math.max(exp, 1e-6)`; `pairScore = Math.max(0, 1 - relErr) * 100`.
  - Overall `score = mean(pairScore)`.
  - `threshold = 100 - tolerancePct` (slider `10..80`, default `35` → `threshold = 65%`).
  - `granted = textMatches && score >= threshold`.
  - **Q02 check:** `expected = [200]`, `actual = [300]`, `mode = 'strict'` → `relErr = 0.5`, `pairScore = 50.0%`, `score = 50.0%`. Denied at default `tolerance = 35%` (`threshold = 65%`); Unlocked once `tolerance >= 50%` (`threshold <= 50%`).

## 4. Rules (`RULE-01..RULE-14`)
- `RULE-01` Pure Vanilla HTML/CSS/JS, zero external libs/CDNs | `RULE-02` `performance.now()` (not `Date.now()`) | `RULE-03` Semantic `<main>`, `<section>`, `<form>`, `<output>` | `RULE-04` 3-repetition enrollment saved in `localStorage` | `RULE-05` Paste/drop blocked on both enrollment & verification | `RULE-06` `event.repeat` & modifier keys ignored | `RULE-07` Backspace/clear syncs timestamps cleanly | `RULE-08` Tolerance slider updates verdict live | `RULE-09` Expected vs actual live cadence bars | `RULE-10` Accessible Unlocked/Denied + numeric `%` | `RULE-11` Bonus #9 Strict vs Normalized mode | `RULE-12` Bonus #10 Last-5 Attempt History | `RULE-13` Zero console errors & XSS hygiene | `RULE-14` `README.md` Q01/Q02 exact-code answers, algorithm docs, screenshots, deploy-ready bundle.
