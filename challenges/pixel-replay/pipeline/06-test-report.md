# 06 — Test Report (`challenges/pixel-replay/`)

## Automated Verification
- **`node --check`** on all 5 `src/js/*.js` files + `tests/pixel-replay.test.cjs`: **6/6 exit `0`**.
- **`node --test challenges/pixel-replay/tests/pixel-replay.test.cjs`**: **7/7 PASS** (`0` fail, `0` skipped, `110.4ms`):
  1. 5-cell drag stroke grouping + revisit preserving original `before` color (`Q01`).
  2. Branching Undo/Redo clearing `redoStack` on new edit + `replayLog` sync.
  3. Eraser, no-op stroke dropping, and undoable Clear Board.
  4. Iterative 4-connected BFS flood fill (enclosed cell, same-color no-op, exterior fill).
  5. Sample artwork + `localStorage` round-trip, `QuotaExceededError`, `SecurityError`, corrupt JSON, invalid schema, and clear-boundary `replayLog` rebuild.
  6. Static hygiene: zero external URLs/CDNs/fonts, zero banned libs, zero unsafe sinks, zero `console.*`, pure DOM CSS Grid (`repeat(16, 1fr)`, `user-select: none`, no `<canvas>` board), zero per-cell event listeners.
  7. WCAG 2.1 AA contrast across 13 color pairs (text `>= 4.5:1`, borders `>= 3.0:1`).

## Live Headless Chrome CDP Verification (`http://127.0.0.1` + `file://`)
- `INIT`: `256` `.pixel-cell` nodes, `16` swatches, `filled: 75`, `undoDepth: 3`, `replayLogLen: 75`, zero horizontal overflow (`1280px`).
- `AFTER_DRAG`: Real 5-cell mouse drag with cell-0 revisit and release **outside** grid grouped cleanly into `1` stroke (`undoDepth: 4`).
- `HISTORY`: Undo → Redo → Undo → new click cleared `redoDepth` to `0` (`filled: 76`, `undoDepth: 4`).
- `AFTER_RELOAD`: `localStorage` preserved exact artwork and history (`filled: 76`, `undoDepth: 4`, `replayLogLen: 76`).
- `MID_REPLAY`: At `cursor: 17`, `isReplaying: true`, `btn-undo.disabled === true`, `btn-clear.disabled === false`.
- `REPLAY_CONTROLS`: Live speed swap `1× → 4×` mid-replay kept `isReplaying: true` at `cursor: 23`; clicking `Clear Board` mid-replay stopped playback immediately and committed undoable clear (`filled: 0`, `undoDepth: 5`, `replayLogLen: 0`).
- `NARROW_480`: `scrollWidth: 465 <= innerWidth: 480` (zero horizontal overflow).
- `FILE_ORIGIN`: Direct `file://` load worked cleanly (`filled: 75`, `undoDepth: 3`).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `studio-home.png` and `replay-active.png` confirmed crisp layout, legible typography, clean proof sheet framing, and disabled edit states during playback.

## Unverified Aspects
- OS save-file dialog during `Export PNG` download and physical touch/stylus drag feel.
- Non-Chromium browsers (Firefox/Safari) and real production HTTPS deploy URL (pending user deploy).
