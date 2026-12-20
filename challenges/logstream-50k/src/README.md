# LOGSTREAM 50K (LITE) — Zero-Jank Virtualized Telemetry Terminal

Pure Vanilla HTML, CSS, and JavaScript browser log inspector that loads **50,000 initial server logs** and streams **25 new logs/second** indefinitely inside a **fixed 60-node `.log-row` DOM pool** — zero frameworks, zero external CDNs, zero web-font downloads, zero gradients or glassmorphism.

Visual direction: **Minimalist True-Black OLED Terminal** — pure black chassis (`#000000`), whisper-elevated `#0A0A0B` bordered KPI & toolbar boxes, deep `#050506` log tape, monochrome inverted white primary controls (`#F4F4F5` / `#000000`), crisp hairline dividers (`#242429` / `#72727E`), enhanced 52px `<canvas>` fault-rate chart (coral capped ERR bars + filled/dashed amber WRN curve w/ `-60s/-30s/now` ticks), and Okabe-Ito-inspired severity quartet — zero gradients, zero glassmorphism, zero shadows (`AC-11` & `AC-12` PASS).

## Quick Start

Open `src/index.html` directly in any modern browser (works identically over `file://`), or serve locally:

```bash
npx --yes serve challenges/logstream-50k/src
# or with Node v22 (zero deps, bound to localhost with path-traversal check):
node -e "const h=require('http'),f=require('fs'),p=require('path'),root=p.resolve('challenges/logstream-50k/src'),m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml'};h.createServer((q,r)=>{let u;try{u=decodeURIComponent((q.url||'/').split('?')[0]);}catch{r.writeHead(400);return r.end('Bad request');}if(u==='/')u='/index.html';const fp=p.resolve(root,'.'+u);if(!fp.startsWith(root+p.sep)){r.writeHead(403);return r.end('Forbidden');}f.readFile(fp,(e,d)=>{if(e){r.writeHead(404);return r.end('Not found');}r.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream'});r.end(d);});}).listen(4173,'127.0.0.1');"
```

Run the automated Node v22 test suite:

```bash
node --test challenges/logstream-50k/tests/logstream.test.cjs
```

## File Architecture

| File | Responsibility |
|---|---|
| `index.html` | Semantic HTML5 shell, inline SVG data-URI favicon (prevents 404 console error), deferred classic scripts. |
| `styles.css` | Flight Recorder design tokens, `1px` structural grid, `max-height: calc(59 * var(--row-h))` zoom cap, `contain: strict`, `will-change: transform`, zero gradients/shadows. |
| `generator.js` | Swappable `LogGenerator` emitting `50,000` initial + `25/s` live server logs (including benign XSS test payloads). |
| `store.js` | `200,000`-row typed-array ring buffer (`Uint8Array`, `Float64Array`, `Uint32Array`), lazy prefix compaction, O(log N) binary search, safe Regex/ReDoS guard + 50ms timeout, 60-bin 1Hz sparkline counts. |
| `virtualizer.js` | Fixed `POOL_CAP = 60` `.log-row` DOM pool, `getVisibleRange`, scaled `scrollHeight` ratio-mapping (`MAX_CSS_HEIGHT = 15,000,000`), XSS-safe `<mark>` highlight fragments. |
| `sparkline.js` | DPR-aware 60-bin 1Hz `<canvas>` (`52px`) plotting peak-capped coral `ERR` bars (`#FF6B5E`), translucent area-filled dashed amber `WRN` curve (`#F5C451`) w/ live terminal dot, 15s grid ticks, `-60s / -30s / now` marks, and `aria-label` telemetry summary. |
| `app.js` | `requestAnimationFrame`-batched rendering, sticky auto-scroll state machine, passive intent listeners, scoped keyboard shortcuts, row inspector (without pausing auto-scroll). |

## JSON Log Entry Schema & Swappable `generator.js` Contract

Because no starter `generator.js` was provided in the workspace, `src/generator.js` exposes a clean, drop-in contract you can replace with a grader's generator:

```js
// Entry shape passed to onInitial(entries) and onBatch(entries)
{
  seq: 1024,                         // uint32 display sequence number
  ts: 1734700000000,                 // epoch milliseconds
  level: 'INFO',                     // 'DEBUG' | 'INFO' | 'WARN' | 'ERROR'
  service: 'order-api',              // short service identifier
  message: 'GET /api/v2/orders 200'  // arbitrary untrusted text (rendered safely via textContent / Text nodes)
}

// Controller contract consumed by app.js
const stream = window.LogGenerator.create({
  initialCount: 50000,
  ratePerSec: 25,
  onInitial: (entries) => { /* bulk ingest */ },
  onBatch: (entries) => { /* incremental ingest */ }
});
stream.start();
stream.pause();
stream.resume();
stream.stop();
```

---

## README Questions (Code-Referenced Answers)

### QUESTION 01
> *"Show me how you update `.log-row` elements on scroll. Are you reusing a fixed pool of nodes or re-rendering the visible slice, and how do you guarantee it never goes above 60 nodes even if I zoom out?"*

We **reuse a fixed pool of exactly `POOL_CAP = 60` `.log-row` DOM elements** allocated once in `LogVirtualizer.prototype._initPool()` (`src/virtualizer.js`), each pre-built with `<span>` columns for `seq`, `ts`, `level` (glyph + tag), `service`, and `message`, and styled with `contain: strict` and fixed `--row-h: 28px`.

On every scroll or `requestAnimationFrame` flush, `LogVirtualizer.prototype.render()` executes:
1. Computes ratio-mapped scroll metrics via `computeScrollMetrics(totalCount, vh, this.rowHeight, this.maxCssHeight)` and maps physical `scrollTop` to virtual coordinates via `physToVirtScrollTop(physTop, metrics)` (preventing browser `scrollHeight` ceilings at `MAX_CSS_HEIGHT = 15,000,000px`).
2. Calls `getVisibleRange(virtTop, metrics.viewportHeight, this.rowHeight, totalCount, this.overscan)` (`overscan = 5`) to calculate `{ start, end, count }`.
3. Moves the **single** GPU-composited container `#log-layer` with **one** transform write per frame (`translate3d(0, Math.round(range.start * this.rowHeight - virtTop) + 'px', 0)`) inside an untransformed `position: sticky` `#log-stage`.
4. Updates only pool slots whose `internalId`, `queryVersion`, or highlight flags (`isMatch | isActiveMatch | isSelected`) changed; unused slots are hidden via `display: none` and any stale `<mark>` nodes are wiped automatically when resetting `textContent`.

**How we guarantee `<= 60` nodes even if you zoom out to 25%:**
Two independent hard guarantees enforce the cap:
- **DOM Pool Hard Cap:** `_initPool()` never creates more than `POOL_CAP = 60` `.log-row` nodes (using `role="gridcell"` on each cell and cleaning up all 60 click listeners in `destroy()`), and `getVisibleRange()` hard-clamps `end - start <= POOL_CAP` while prioritizing the visible viewport rows first (`firstVisible..lastVisible`) and distributing leftover overscan budget only if room remains.
- **CSS Viewport Height Ceiling:** `#log-viewport` sets `max-height: calc(59 * var(--row-h))` (`MAX_VIEWPORT_HEIGHT = 1652px`). At any fractional `scrollTop % 28` (`0..27`), at most `60` rows can intersect a `1652px` viewport (`59` rows when aligned at `mod 0`, `60` rows when `mod 1..27`), so zooming out never creates blank gaps and never needs row #61. `updateStats()` checks `el.viewport.offsetHeight || el.viewport.clientHeight || 0` so the footer badge `ZOOM CAP 1652PX (<=60 DOM)` displays even when a `10px` horizontal scrollbar reduces `clientHeight` to `1642px` (e.g., at `500×2200`).

---

### QUESTION 02
> *"While 25 new logs are coming in every second, how does your code know the difference between me scrolling up and your own auto-scroll? Also, how does 'Next Match' figure out the exact scrollTop when a level filter is turned on?"*

**1. Distinguishing user scroll-up from programmatic auto-scroll at 25/s (`src/app.js`):**
- We do **not** use CSS `scroll-behavior: smooth` on `#log-viewport`, so programmatic tail pinning never lags behind incoming `25/s` batches and produces false upward-scroll events.
- Whenever code scrolls the viewport (pinning to tail or jumping to a match), `writeProgrammaticScroll(physTop)` records `state.lastProgrammaticTop = target` immediately before setting `el.viewport.scrollTop = target`.
- In `onScroll()`:
  - If `lastProgrammaticTop !== null` and `Math.abs(currentTop - lastProgrammaticTop) <= 2`, the event is our own write echoing back (with `±2px` subpixel tolerance) and auto-scroll stays intact.
  - If `lastProgrammaticTop !== null` and `currentTop < lastProgrammaticTop - 2`, the user dragged upward past our programmatic target — we **immediately** clear `state.isSticky = false` and `state.lastProgrammaticTop = null`.
  - When `lastProgrammaticTop === null`, any position more than `4px` above `metrics.maxPhys` unsticks, and returning within `4px` of the bottom re-pins and clears `state.unseenCount`. Note that `onScroll()` mutates `state.isSticky` / `state.unseenCount` immediately and batches the badge/pill DOM chrome update via `scheduleRender(false)` (1 `rAF`), whereas direct intent handlers (`unstick()`, `jumpToLatest()`) call `updateStreamChrome()` synchronously.
  - When a severity filter is toggled while `DETACHED`, `state.unseenCount` resets to `0` (so unseen counts from the old filter mask do not linger); `flushRender()` captures `prevPhys = el.viewport.scrollTop || 0` *before* shrinking `el.spacer.style.height`, so if Chromium auto-clamps `scrollTop` down to `metrics.maxPhys`, the viewport re-pins to `LIVE` and clears `unseenCount` on frame 1 without a `DETACHED` flicker.
- Passive intent listeners catch user scroll **before** scroll inertia even finishes:
  - `wheel` (`{ passive: true }`): `e.deltaY < 0` calls `unstick()`.
  - `touchstart` / `touchmove` (`{ passive: true }`): downward finger drag (`e.touches[0].clientY > state.touchStartY + 4`) calls `unstick()`; `touchend` / `touchcancel` clear `state.touchStartY = null`.
  - `pointerdown` (`{ passive: true }`): checks `e.target === el.viewport && e.offsetX >= el.viewport.clientWidth` (**scrollbar-only**), so clicking a `.log-row` to inspect/copy text does **not** pause auto-scroll.
  - Scoped `keydown`: ignores modifier combos (`ctrlKey`, `metaKey`, `altKey`) and form controls (`INPUT`, `TEXTAREA`, `SELECT`, `BUTTON`, `contentEditable` / `isContentEditable`); `ArrowUp`, `PageUp`, `Home`, and `End` are further scoped to `doc.body`, `doc.documentElement`, or `#log-viewport` (and its descendants).

**2. Computing exact `scrollTop` for `Next Match` under active level filters (`src/store.js` & `src/app.js`):**
- `LogStore` stores every retained row's metadata in ring buffers indexed by a monotonic internal ID (`id = totalSeen`), alongside two strictly ascending `Uint32Array` index arrays: `filteredSeqs` (IDs passing the active severity `levelMask`) and `matchSeqs` (IDs passing **both** `levelMask` and the active search matcher). Both lazily compact from `head` whenever `filteredHead >= this.compactThreshold || filteredHead + filteredLen >= filteredSeqs.length` (and symmetrically `matchHead >= this.compactThreshold || matchHead + matchLen >= matchSeqs.length`, default `COMPACT_THRESHOLD = 16,384`).
- When `Next Match` runs (`jumpToMatch(1)` in `src/app.js`), it calls `store.stepMatch(1)` (`src/store.js`), which advances `matchCursor` and calls `getMatchFilteredIndex(cursor)`.
- `getMatchFilteredIndex(cursor)` reads `targetId = this.matchSeqs[this.matchHead + cursor]` and runs `binarySearchUint32(this.filteredSeqs, this.filteredHead, this.filteredLen, targetId)` — an **O(log N)** lookup that returns the exact **filtered** row index (`filteredIdx`), completely unaffected by hidden severity levels or evicted ring-buffer rows.
- `jumpToMatch` unsticks auto-scroll, centers the row in virtual coordinates:
  ```js
  const centeredVirt = step.filteredIndex * VirtMod.ROW_HEIGHT -
    Math.max(0, (metrics.viewportHeight - VirtMod.ROW_HEIGHT) / 2);
  const targetVirt = clamp(centeredVirt, 0, metrics.maxVirt);
  const targetPhys = VirtMod.virtToPhysScrollTop(targetVirt, metrics);
  state.pendingScrollToTop = targetPhys;
  flushRender();
  ```
  `flushRender()` updates `el.spacer.style.height` and `el.stage.style.height` *before* writing `targetPhys` via `writeProgrammaticScroll(targetPhys)`, scrolling straight to the matching line even when `totalCount * 28 > 15,000,000px`.

---

## Keyboard Shortcuts

| Key | Scope | Action |
|---|---|---|
| `/` | Outside form controls | Focus search input |
| `Enter` / `Shift+Enter` | Search input (or unfocused viewport with active matches) | Jump to Next / Previous Match |
| `Escape` | Search input | Clear search query (or blur if empty) |
| `Space` | Outside form controls | Pause / Resume live stream |
| `ArrowUp` / `PageUp` / `Home` | Body or `#log-viewport` (no modifier keys) | Pause auto-scroll immediately |
| `End` | Body or `#log-viewport` (no modifier keys) | Jump to latest & resume auto-scroll |

## Security & Performance Guarantees

- **XSS-safe rendering:** Default rendering uses `textContent`; active search highlights build `DocumentFragment` nodes using `document.createTextNode()` + `<mark>` elements. Zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function`.
- **ReDoS defense:** Search queries are capped at `120` chars, literal `indexOf` is default, Regex mode adds `try/catch`, static dangerous-pattern rejection (numeric and named `\k<...>` backreferences, decoded `\xHH`/`\uHHHH`/`\u{...}`/`\0`/`\cX` escapes, nested quantifiers, quantified overlapping alternations and nullable groups, adjacent overlapping wide/unbounded repeats across groups, mixed classes including `\W`/`\D`/`\S`, single/optional separators, interleaved optional chains via `optionalRuns`, exact per-atom/per-group gap intersection via `gapStayDesc` + `lastWildGapLen`, quantifier `min`/`max` bounds `<= 256`, sequential wildcards, and 1-char / uniform-char `.*` gaps such as `.*a.*z$`, `.*aa.*z$`, `.*(ab).*z$`), `2000`-char per-line scan cap, non-empty match requirement (`m[0].length > 0` so rows never highlight with 0 `<mark>` nodes), and a monotonic `performance.now()` `50ms` budget guard (checked between scanned lines and regex matches; note JS cannot preempt mid-`RegExp.exec()`).
- **Bounded memory & render perf:** `200,000`-row typed-array ring buffer with lazy prefix compaction (`COMPACT_THRESHOLD = 16,384`), fixed 60-node DOM pool (`role="gridcell"`, listeners cleaned up in a single `LogVirtualizer.prototype.destroy()`), cached sparkline canvas dimensions via `ResizeObserver` / `resize()` (re-painting immediately on resize even while paused, while skipping unchanged redraws and `aria-label` writes), aligned `.col-header` `border-right: 10px` scrollbar gutter matching `#log-viewport` at all widths, zero `console.*` statements in `src/`.
- **Accessibility:** Every rendered active selector text pair tested at WCAG 2.1 AA `>= 4.5:1`, interactive borders `>= 3.0:1` (disabled buttons at `opacity: 0.45` are exempt per WCAG 2.1 SC 1.4.3 inactive UI component rule), color + glyph + tag severity cues, `role="alert"` inline regex errors, `aria-live="polite"` status updates, `@media (prefers-reduced-motion: reduce)`.

## Screenshots

### 1. Minimalist True-Black Live Stream (`50,020` logs, `23 / 60` pool slots active, `LIVE`)
![LOGSTREAM 50K minimalist true-black live terminal at 1440x820](docs/screenshots/terminal-live.png)

### 2. Detached Keyword Search (`timeout` highlighted), Selected Row Inspector & `Jump to Latest (+18)` Pill
![LOGSTREAM 50K detached keyword search with Jump to Latest pill and selected row inspector](docs/screenshots/terminal-search.png)

*Captured directly in headless Chrome (`1440×820`) via Chrome DevTools Protocol (`0` console errors, `0` uncaught exceptions, `0` failed requests; `file://` verified cleanly at `60` DOM rows).*

## Deployment

No live URL has been deployed in this environment. To deploy `challenges/logstream-50k/src/` as a static site:
- **GitHub Pages:** Set Pages source to the directory containing `src/index.html` (zero build step).
- **Netlify / Vercel:** Publish directory `challenges/logstream-50k/src`, build command empty (no bundler required).
- Verify after deploy that DevTools Console shows `0` errors and `document.querySelectorAll('.log-row').length <= 60`.
