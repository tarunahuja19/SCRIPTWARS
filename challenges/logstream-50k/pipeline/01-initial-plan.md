# Stage 1 — Initial Plan (Plan P1)

**Assigned Screenshots:** `SS-01`, `SS-02`, `SS-03`

## Objective
Build **LOGSTREAM 50K (LITE)** — a zero-jank, pure Vanilla HTML/CSS/JS virtualized browser log inspector inside `challenges/logstream-50k/` capable of ingesting `50,000` initial server logs plus `25` live logs/second indefinitely without freezing the UI, leaking memory, or exceeding `60` `.log-row` DOM nodes.

## Scope & Checkpoints
- **CP1 (100 pts):** Swappable `src/generator.js` (`50,000` initial + `25/s` live), windowed virtualization with hard `<= 60` `.log-row` cap, Pause/Resume toggle, live stats strip (`Total Logs`, `Filtered Count`, `Active DOM Nodes`).
- **CP2 (100 pts):** Sticky auto-scroll when pinned to bottom, immediate unstick on upward user scroll with `"Jump to Latest (+N)"` pill, multi-select severity filter (`DEBUG`, `INFO`, `WARN`, `ERROR`), keyword search with match count, inline highlights, and `Next`/`Previous Match` jump navigation.
- **Bonus (User Story #9):** Both **Regex search** (with invalid-regex + ReDoS + 50ms timeout guard) AND **live Canvas 60-bin 1Hz ERR/WRN sparkline**.

## Key Risks Identified Upfront
1. **No starter `generator.js` in workspace:** Build a clean, realistic, drop-in `src/generator.js` exposing `window.LogGenerator.create(...)` and document how to swap a grader's file in.
2. **Zoom-out `<= 60` violation:** Even at 25% browser zoom, a naive `viewportHeight / 28 + 2 * overscan` exceeds 60 nodes. Must enforce both a fixed 60-node DOM pool AND a CSS `max-height: calc(59 * var(--row-h))` viewport cap.
3. **CSS `scrollHeight` browser ceiling (~15–33M px):** Ratio-map virtual scroll space to physical scroll space when `totalCount * rowHeight > MAX_CSS_HEIGHT`.
4. **Auto-scroll vs. user scroll race:** Smooth CSS scrolling (`scroll-behavior: smooth`) fights `25/s` appends and creates false scroll-up events; use instant programmatic writes with `lastProgrammaticTop` (`±2px` tolerance) plus passive input intent listeners (`wheel`, `touchstart`, scrollbar-only `pointerdown`, scoped `keydown`).
5. **Unbounded memory & XSS:** Use typed-array ring buffer (`capacity = 200_000`) with lazy compaction, `textContent` / `createTextNode` + `<mark>` fragments only, zero unsafe HTML sinks, and static ReDoS + runtime guards.
6. **Non-AI-slop visual bar:** Avoid default SaaS dark gradients, purple/neon glows, glass cards, and emoji icons. Hand off to Research for Awwwards industrial/monospace telemetry references.

## Non-Goals
- No React, TanStack Virtual, bundlers, npm runtime deps, CDNs, or external web fonts.
- No changes to `challenges/gatecraft-lite/` and no git branch switching/pushing.
