# Stage 7 — Guard Audit Report

**Assigned Screenshots:** `SS-02`, `SS-04`, `SS-05`, `SS-06`, `SS-08`
**Audited Target:** `challenges/logstream-50k/src/` + `tests/logstream.test.cjs` + `08-submission/site/`

## Round 1 Findings (Pre-Fix Audit — Historical Record)
Independent Round 1 audit (`DeepInvestigator`) identified the following defects:
- **P1 (`src/store.js`):** Named backreferences `\k<...>` not rejected; `branchAtomKeyFromEscape()` did not decode/wildcard `\xHH`, `\uHHHH`, `\0`, `\cX` (`(\x61|a)+$`, `(\u0061|a)+$`, `(\0|\x00)+$` hung >2s); missing `\W`/`\D`/`\S` handling; `wildcardChain`/`repeatAtomCount` reset unconditionally across groups, mixed classes (`a+[a-z]+a+[a-z]+a+$`, `\S+\w+\S+\w+\S+$`, `\D+\w+\D+\w+\D+$`, `a+[^b]+a+[^b]+a+$`), and single/optional separators (`'a?'.repeat(25)+'a{25}'`, `a+a{1}a+$`, `a+b?a+$`); 2+ adjacent wide repeats allowed; `appendBatch()` sampled `(i & 15)` instead of `(scanned++ & 15)` and returned `entries.length` instead of actual non-null `added`; zero-length regex `a*` matched rows with `0` `<mark>` nodes.
- **P1 (`src/styles.css`):** `.col-header-inner` and `.log-spacer` used `min-width: 722px` despite `20px` horizontal padding/border (`742px`), clipping rightmost `10px` of `.col-msg` inside `.log-stage { overflow: hidden }` at `<= 742px`.
- **P2 (`src/app.js`):** Keyboard handler did not ignore `ctrlKey`/`metaKey`/`altKey` or scope `ArrowUp`/`PageUp`/`Home`/`End` to body/viewport; `zoom-cap-notice` used `clientHeight` (`1642px` with horizontal scrollbar at `500×2200`) instead of `offsetHeight`; detached filter-shrink left stale `unseenCount`.
- **P2 (`src/README.md`, `pipeline/04-master-plan.md`):** 9 README symbol/behavior drifts (incl. unguarded Node dev server snippet) and 3 stale signatures in `04-master-plan.md`.
- **P3 (`src/app.js`, `src/sparkline.js`, `src/virtualizer.js`, `src/styles.css`):** Late `onCopyRow` Promise could mutate unmounted DOM; `touchStartY` not cleared on `touchend`/`touchcancel`; `btnSearchClear` waited for 80ms debounce; `sparkline.render()` called `getBoundingClientRect()`, rewrote `aria-label`, and redrew every batch; `role="cell"` used instead of `role="gridcell"`; no `LogVirtualizer.destroy()`; missing `:hover` styles on active chips, `.btn-toggle`, and `.btn-mini`.

## Round 2 Post-Fix Guard Matrix (`RULE-01..RULE-18`)

| Rule | Check | Evidence | Status |
|---|---|---|---|
| `RULE-01` | Zero external CDNs, fonts, or `http(s)://` URLs (incl. `README.md`) | `AC-11` scans `src/*.html|css|js|md` (SVG `xmlns` scrubbed); Chrome CDP `FAILED_REQS: []` | `PASS` |
| `RULE-02` | Zero unsafe HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `DOMParser`, `createContextualFragment`) | `AC-11` regex scan across all `src/*.js` | `PASS` |
| `RULE-03` | Zero dynamic code execution (`eval`, `new Function`, string timers, `new Worker`, `javascript:`) | `AC-11` regex scan across all `src/*.js` | `PASS` |
| `RULE-04` | Zero inline HTML event handlers (`onclick=`, etc.) | `AC-11` scan across `src/index.html` | `PASS` |
| `RULE-05` | Zero network/storage APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `localStorage`, `sessionStorage`) | `AC-11` scan across all `src/*.js` | `PASS` |
| `RULE-06` | Zero `console.*` statements in `src/` | `AC-11` scan across all `src/*.js`; Chrome CDP `CONSOLE_ERRORS: []`, `EXCEPTIONS: []` | `PASS` |
| `RULE-07` | XSS payload immunity (live stream + search `<mark>` highlighting) | Deterministic `<img onerror>`, `<script>`, `<svg onload>` payloads; `0` elements created, `window.__xss === 0` in VM and Chrome CDP | `PASS` |
| `RULE-08` | ReDoS defense (query length, static analyzer, line cap, non-empty match, `50ms` monotonic guard) | `AC-09` (83 rejected bypasses incl. `a+((?:a|b))a+$`, `a+[ab]{2}a+$`, interleaved optional chains, `.*a.*z$`/`.*aa.*z$`/`.*(ab).*z$`, `a{257,}`; 25 real/safe queries allowed); `219`-pattern `vm` probe: `0` hangs; live Chrome CDP `0.1–0.5ms` rejections + `a*` `51.7ms` budget abort | `PASS` |
| `RULE-09` | Zero gradients, glassmorphism, drop shadows, text shadows, `@import`, `url()` | `AC-11` CSS scan; visually inspected across all 3 screenshots | `PASS` |
| `RULE-10` | Fixed `.log-row` DOM pool strictly `<= 60` across offsets & `25%` zoom | `AC-02` exhaustive `mod 0..27` & `vh <= 1652`; single `LogVirtualizer.prototype.destroy` definition; Chrome CDP `rowCount: 60`, `500×2200` `offsetHeight: 1652` badge visible | `PASS` |
| `RULE-11` | Scaled `scrollHeight` accuracy (`1,000,000` rows, `MAX_CSS_HEIGHT = 15,000,000`) | `AC-03` exact start/end, mid drift `< 0.01px` | `PASS` |
| `RULE-12` | Bounded `200,000`-row ring buffer, lazy compaction & non-null `added` count | `AC-05/07/10` + `appendBatch` null-entry & trailing-null tests | `PASS` |
| `RULE-13` | Sticky auto-scroll vs user intent separation + no row-click unstick | `AC-04/06/08/10` + live Chrome CDP row click stays `LIVE`, wheel/scrollbar detach, `Jump to Latest (+3)` pill, detached filter-shrink re-pins on frame 1 | `PASS` |
| `RULE-14` | Narrow-viewport layout integrity (no horizontal clipping & header alignment at `500×700`) | `min-width: 742px` + `.col-header` `border-right: 10px`; Chrome CDP `vpScrollLeft: 274 === hdrScrollLeft: 274`, `hdrCells === rowCells`, `msgRight: 469 <= rowRight: 479 <= stRight: 479` | `PASS` |
| `RULE-15` | Keyboard modifiers & focus scoping + `destroy()` / `ResizeObserver` safety | `AC-04/06/08/10` + Chrome CDP (`Ctrl+/` blurred `false`, `Ctrl+Space`, `Alt+Home`, `.top-bar` `ArrowUp`); `ResizeObserver` redraws while paused (`blanked: false`); late `onCopyRow` Promise & `virtualizer.destroy()` cleanup | `PASS` |
| `RULE-16` | ARIA semantics & WCAG 2.1 AA contrast | `300` `role="gridcell"` / `0` `role="cell"`, `role="alert"`, `aria-live="polite"`, `AC-12` text `>= 4.5:1` / borders `>= 3.0:1` (disabled buttons exempt per SC 1.4.3) | `PASS` |
| `RULE-17` | Code-accurate `README.md` (`Q01`/`Q02`), localhost path-traversal-safe dev snippet, 3 embedded screenshots | `AC-12b` + manual review + visual inspection of all 3 re-captured PNGs | `PASS` |
| `RULE-18` | Deploy mirror parity, zero secrets/temp files/`node_modules`, no fabricated live URL | `08-submission/site/` SHA-256 parity check vs `src/` executed after final re-sync | `PASS` |

## Round 3 Review Findings Closed
- **`src/virtualizer.js`:** Removed 3 duplicate `LogVirtualizer.prototype.destroy =` blocks erroneously placed inside `getVisibleRange()`, `computeScrollMetrics()`, and `render()`.
- **`src/store.js`:** Replaced `allGapCharsMatch()` with exact `intersectDesc()` + `gapStayDesc`/`inGapStay` propagation, replaced `optionalChain` with `optionalRuns`, added `lastWildGapLen` + `!gapStayDesc` wildcard-gap check, and enforced `q.min <= MAX_QUANTIFIER_REPEAT`. Closed all `>250ms` hangs (`a+((?:a|b))a+$`, `a+[ab]{2}a+$`, `a+([\x61\x62])a+$`, `.*a.*z$`, `.*aa.*z$`, `.*(ab).*z$`, interleaved optionals).
- **`src/sparkline.js`:** Repainted cached snapshot inside `ResizeObserver` callback (fixed blank canvas on resize while paused).
- **`src/app.js`:** Captured `prevPhys` before mutating `spacer.style.height` (fixed dead auto-clamp branch & 1-rAF `DETACHED` flicker in real Chromium), cleared `lastCopyTimer` on `selectRow()`, and broadened `contenteditable` check (`""`, `"true"`, `"plaintext-only"`).
- **`src/styles.css`:** Added `border-right: 10px solid var(--bg-surface)` on `.col-header` (eliminated `10px` header column drift at `500×700` scrolled fully right).

## Known Residual Risks (Non-Blocking)
- `Minor Robustness Risk` — Static ReDoS heuristics cannot preempt JavaScript mid-`RegExp.exec()` if an unanticipated polynomial pattern passes static checks; `MAX_LINE_SCAN = 2000` and monotonic `performance.now()` `50ms` budget cap total scan work between lines/matches.
- `Shallow Verification` — Browser zoom tested via viewport-height overrides (`500×2200`) rather than native Chromium zoom slider; non-Chromium engines and multi-minute heap profiling not executed.
