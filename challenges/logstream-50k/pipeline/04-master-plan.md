# Stage 4 — Master Plan (Plan P2)

**Assigned Screenshots:** `SS-01`, `SS-03`, `SS-04`, `SS-07`

## Locked File Tree (`challenges/logstream-50k/`)
```
challenges/logstream-50k/
  inputs/
    screenshot-manifest.md
    extracted-brief.md
  pipeline/
    01-initial-plan.md
    02-research.md
    03-ideation.md
    04-master-plan.md
    05-dev-notes.md
    06-test-report.md
  src/
    index.html        # Semantic HTML5 shell + inline SVG data-URI favicon + deferred classic scripts
    styles.css        # Flight Recorder design tokens, 1px hairline grid, zoom-cap max-height, zero gradients
    generator.js      # Swappable LogGenerator producing 50k initial + 25/s realistic logs incl. benign XSS entries
    store.js          # 200k typed-array ring buffer, lazy compaction, O(log N) binary search, safe regex/ReDoS guard, 60s sparkline bins
    virtualizer.js    # Fixed POOL_CAP=60 .log-row pool, ratio-mapped scrollHeight (MAX_CSS_HEIGHT=15M), safe <mark> fragments
    sparkline.js      # 60-bin 1Hz DPR Canvas telemetry renderer (ERR bars + WRN dashed polyline)
    app.js            # rAF batching, sticky auto-scroll state machine, passive intent listeners, scoped keyboard shortcuts
    README.md         # Architecture, exact-code Q01/Q02 answers, generator contract, schema, deploy guide, screenshot section
  tests/
    logstream.test.cjs # Node v22 node:test suite covering AC-01..AC-12 + full WCAG contrast audit + static hygiene
```

## Module Contracts (Dual-Env UMD-lite: browser `window.*` + Node `module.exports`)
1. `generator.js`: `LogGenerator.create({ initialCount = 50000, ratePerSec = 25, onInitial, onBatch, seed })` -> `{ start(), pause(), resume(), stop(), isPaused() }`. Entry shape: `{ seq, ts, level, service, message }`. Levels: `DEBUG`, `INFO`, `WARN`, `ERROR`. Benign XSS test entries included literally (e.g., `<img src=x onerror="window.__xss=1">`, `<script>window.__xss=1</script>`).
2. `store.js`: `LogStore` with `DEFAULT_CAPACITY = 200_000`, `COMPACT_THRESHOLD = 16_384`, `MAX_QUERY_LEN = 120`, `MAX_LINE_SCAN = 2000`, `REGEX_TIME_BUDGET_MS = 50`. Typed arrays: `levels (Uint8Array)`, `ts (Float64Array)`, `seqs (Uint32Array)`, `services[]`, `messages[]`, `filteredSeqs (Uint32Array)` + `filteredHead`, `matchSeqs (Uint32Array)` + `matchHead`. Incremental `appendBatch(entries)`, `setLevelMask(mask)`, `setSearch(query, isRegex)`, `compileSearch(query, isRegex)`, `getMatchFilteredIndex(cursor)` via binary search in `filteredSeqs`, `getRowAtFilteredIndex(idx)`, `getSparklineSnapshot()`, `clear()`. Counts matching **rows** explicitly.
3. `virtualizer.js`: Exports `POOL_CAP = 60`, `ROW_HEIGHT = 28`, `OVERSCAN = 5`, `MAX_CSS_HEIGHT = 15_000_000`, `MAX_VIEWPORT_HEIGHT = 59 * 28` (`1652`), `getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan = 5)`, `computeScrollMetrics(totalCount, viewportHeight, rowHeight, maxCssHeight)`, `physToVirtScrollTop(physScrollTop, metrics)`, `virtToPhysScrollTop(virtScrollTop, metrics)`, `createHighlightFragment(doc, text, matcher, isActiveRow, activeState)`, `LogVirtualizer`. Fixed 60-slot `.log-row` pool created once inside `#log-layer`; single `translate3d(0, start * rowH - virtScrollTop, 0)` per render; `contain: strict` on rows; unused slots `display: none`.
4. `sparkline.js`: `SparklineRenderer.create(canvas)` rendering 60-bin 1Hz `ERR` solid bars (`#FF703D`) + `WRN` dashed polyline (`#F2B830`), DPR-scaled, crisp baseline/axis ticks, no gradients, updates `aria-label` with latest summary.
5. `app.js`: Wires `LogGenerator`, `LogStore`, `LogVirtualizer`, `SparklineRenderer`. Single `rAF` flush per frame. Instant `scrollTop = maxPhys` when sticky; `lastProgrammaticTop` (`±2px` tolerance) ignores only self-triggered scroll events. Passive `wheel (deltaY < 0)`, `touchstart`, scrollbar-only `pointerdown` (`e.target === viewport && e.offsetX >= viewport.clientWidth`), scoped `keydown` (skip inputs/buttons/selects/textareas). `"Jump to Latest (+N)"` pill resets unseen count and re-pins.

## Acceptance Criteria (`AC-01..AC-12`)
- `AC-01`: Load `50,000` initial logs cleanly/fast + sustain `25/s` live batch appends without UI freeze.
- `AC-02`: `document.querySelectorAll('.log-row').length <= 60` strictly at load, scroll, filter, search, resize, and 25% zoom (`vh <= 1652`, every `scrollTop % 28` from `0..27`).
- `AC-03`: Scaled `scrollHeight` ratio-mapping (`1,000,000` rows, `rawH=28M`, `MAX_CSS_HEIGHT=15M`) keeps start/middle/end accurate with zero row overlap or drift.
- `AC-04`: Sticky auto-scroll pins to tail; scrolling up (`wheel deltaY < 0`, scrollbar drag, `ArrowUp`/`PageUp`/`Home`, or `physScrollTop < lastProgrammaticTop - 2`) immediately pauses auto-scroll and shows `"Jump to Latest (+N)"`; clicking a `.log-row` does NOT unstick.
- `AC-05`: Multi-select level filters (`DEBUG`, `INFO`, `WARN`, `ERROR`) + `ALL` reset filter both historical and incoming rows accurately with live per-level counts.
- `AC-06`: Live keyword search counts matching rows accurately, highlights matches with `<mark>` (passive vs active), and clears marks completely on pool recycle / empty query.
- `AC-07`: `Next`/`Previous Match` uses O(log N) binary search over `filteredSeqs` to compute exact target `scrollTop` even under active level filters and ring-buffer eviction.
- `AC-08`: Live stats (`Total Seen`, `Filtered`, `Visible / 60 Pool`, `Matches`), Pause/Resume toggle, and scoped shortcuts (`/`, `Enter`, `Shift+Enter`, `Space`, `End`).
- `AC-09`: Regex search handles valid patterns, invalid syntax (`role="alert"`), static ReDoS rejection, `<= 120` length, `<= 2000` per-line scan, and `50ms` wall-clock abort guard; Canvas sparkline draws 60-bin `ERR`/`WRN` history.
- `AC-10`: XSS payloads render literally as text nodes (`0` `<img>`/`<script>` created). Zero console errors and bounded `200,000`-row ring buffer with lazy compaction (`head >= 16_384`).
- `AC-11`: Static hygiene: zero external URLs/CDNs/fonts, zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval`/`new Function`/string timers/`javascript:`/`new Worker()`, zero `console.*` in `src/`.
- `AC-12`: Every rendered selector text pair in `src/styles.css` achieves WCAG AA `>= 4.5:1` contrast (large/UI borders/icons `>= 3.0:1`), and `README.md` answers Q01 & Q02 referencing real implemented functions.
