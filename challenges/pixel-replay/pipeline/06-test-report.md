# 06 — Test Report (`challenges/pixel-replay/`)

## Automated Verification
- **`node --check`** on all 5 `src/js/*.js` files + `tests/pixel-replay.test.cjs`: **6/6 exit `0`**.
- **`node --test challenges/pixel-replay/tests/pixel-replay.test.cjs`**: **7/7 PASS** (`0` fail, `0` skipped, `132.2ms`):
  1. 5-cell drag stroke grouping + revisit preserving original `before` color (`Q01`).
  2. Branching Undo/Redo clearing `redoStack` on new edit + `replayLog` sync.
  3. Eraser, no-op stroke dropping, and undoable Clear Board.
  4. Iterative 4-connected BFS flood fill (enclosed cell, same-color no-op, exterior fill).
  5. Sample artwork + `localStorage` round-trip, `QuotaExceededError`, `SecurityError`, corrupt JSON, invalid schema, and clear-boundary `replayLog` rebuild.
  6. Static hygiene: zero external URLs/CDNs/fonts, zero banned libs, zero unsafe sinks, zero `console.*`, pure DOM CSS Grid (`repeat(16, 1fr)`, `user-select: none`, no `<canvas>` board), zero per-cell event listeners.
  7. Sunny Craftroom Whiteboard WCAG 2.1 AA contrast across 15 color pairs (blueberry `6.02:1`, plum `6.69:1`, honey `6.03:1`, peach `5.60:1`, borders `>= 3.37:1`).

## Live Headless Chrome CDP Verification (`1440×820` + `480×800` + `file://`)
- `HOME`: `filled: 75`, `undoDepth: 3`, `replayLogLen: 75`, fits cleanly inside `1440×820` with zero vertical scrollbar and zero horizontal side gaps.
- `REPLAY_MID`: At `cursor: 18` (`2×` speed), `isReplaying: true`, edit tools disabled, `Stop Replay` & `Clear Board` active.
- `AFTER_DRAG`: Real mouse drag across 3 cells grouped cleanly into `1` stroke (`filled: 78`, `undoDepth: 4`).
- `UNDO_REDO`: Undo → Redo restored exact depths (`3/1/4`).
- `RELOADED`: `localStorage` preserved exact artwork (`filled: 78`, `undoDepth: 4`, `replayLogLen: 78`).
- `NARROW_480`: `scrollWidth: 465 <= innerWidth: 480` (zero horizontal overflow).
- `FILE_ORIGIN`: Direct `file://` load worked cleanly (`filled: 75`, `undoDepth: 3`).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `1440×820` `studio-home.png` and `replay-active.png` confirmed visible moving cute background diagrams (never overlapping controls), left corner-screwed whiteboard with 4 cute brown slotted screws, right 4 separate pastel-accented tool cards, redesigned rounded header, and zero clipping/overlap.

## Unverified Aspects
- OS save-file dialog during `Export PNG` download and physical touch/stylus drag feel.
- Non-Chromium browsers (Firefox/Safari) and real production HTTPS deploy URL (pending user deploy).
