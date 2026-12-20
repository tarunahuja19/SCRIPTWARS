# 04 — Master Plan (Phase 2)

## 1. 100% Traceability (`RES-01..RES-06`, `IDEA-01..IDEA-10`)
- `RES-01 -> IDEA-01,05,08` | `RES-02 -> IDEA-01,05,09` | `RES-03 -> IDEA-02,03` | `RES-04 -> IDEA-07` | `RES-05 -> IDEA-06` | `RES-06 -> IDEA-04,09,10`. Zero orphans.

## 2. File Tree (`challenges/pixel-replay/`)
```
src/
  index.html          # Semantic studio shell, classic <script defer>, inline SVG favicon
  styles.css          # Cutting-Mat Riso Atelier tokens, CSS Grid repeat(16, 1fr), reduced-motion
  README.md           # Q01/Q02 exact-code answers, data structures, screenshots, deploy guide
  docs/screenshots/   # studio-home.png, replay-active.png
  js/
    constants.js      # GRID_SIZE=16, 16-color riso palette, replay speeds (1x/2x/4x), sample sprite
    history.js        # Pure headless state/stroke/Undo/Redo/replayLog/floodFill (Node-testable)
    storage.js        # Schema-validated localStorage wrapper (quota/security fallback)
    exporter.js       # Crisp 256x256 nearest-neighbor PNG export via offscreen canvas toBlob
    app.js            # Event delegation, pointer capture, Replay player, shortcuts, live HUD
tests/
  pixel-replay.test.cjs
```

## 3. WCAG 2.1 Verified Design Tokens
- `--desk: #162925` (Pine cutting mat; ΔE76 `13.6` vs GC, `13.3` vs LS, `80.9` vs PT)
- `--panel: #1E3530` | `--sunken: #101F1C` | `--border-ui: #688A81` (`3.45–4.49:1`)
- `--ink: #F4EFE3` (`11.39–14.82:1`) | `--muted: #B5C8C1` (`7.46–9.72:1`)
- `--coral: #FF7A63` (`6.65:1` sunken on coral, `5.11:1` on panel) | `--ochre: #F0BE45` (`9.84:1` sunken on ochre, `7.56:1` on panel) | `--sky: #66B3FF` (`5.88:1` on panel)
- Proof sheet plate around 16×16 pure DOM grid: `#FCFBF7` with subtle `#EDE8DC` transparency checker.

## 4. Exact Contracts
- **`history.js`**:
  - `cells`: `Array(256)` of `null | '#RRGGBB'`.
  - `undoStack`: `[{ id, tool, color, changes: [{ index, before, after }] }]`.
  - `redoStack`: popped strokes; cleared to `[]` whenever `commitStroke()` runs on a new edit.
  - `replayLog`: **separate chronological flat array** `[{ strokeId, index, color, tool }]` built strictly from active committed strokes (rebuilt via `syncReplayLog()` after `undo()`/`redo()`, appended directly on `commitStroke()`, never mutated during replay playback!).
  - `beginStroke()` creates `strokeSeen = new Map()` (`index -> { before, after }`). `applyStrokeCell()` saves `before` **only on first visit** to `index` during the drag; `commitStroke()` drops no-op entries (`before === after`), pushes 1 grouped stroke to `undoStack`, clears `redoStack = []`, and appends atomic entries to `replayLog`.
  - `floodFill(cells, startIndex, targetColor)` uses iterative 4-connected BFS (zero recursion).
- **Replay Controller (`app.js`)**:
  - Reads strictly from a snapshot copy of `state.replayLog` using `replay.runId` + `replay.timerId` (`setTimeout`, speeds `1× = 120ms`, `2× = 60ms`, `4× = 30ms`).
  - Disables all editing tools/grid/Clear/Undo/Redo (`isReplaying = true`, wait: **Clear Board** and **Speed buttons** and **Stop** STAY ENABLED specifically so judges can test `SS-06` Q02 live!).
  - Changing speed mid-replay clears the pending timeout and reschedules the next step immediately using the new delay without restarting or duplicating timers.
  - Clicking **Clear Board** mid-replay immediately calls `stopReplay()` (cancels timer, increments `runId`, clears `isReplaying`), then commits a grouped `clear` stroke (undoable!).
- **`storage.js`**: Key `pixelreplay.v1.state`. Validates schema strictly (`version === 1`, `cells.length === 256`, valid `#RRGGBB` or `null`, valid stroke arrays). Safe `try/catch` for `SecurityError`/`QuotaExceededError`/`NS_ERROR_DOM_QUOTA_REACHED`.
- **`exporter.js`**: Offscreen `<canvas>` (`256×256`, `imageSmoothingEnabled = false`) exporting crisp transparent PNG via `toBlob('image/png')`.

## 5. Rules (`RULE-01..RULE-14`) & Acceptance Criteria (`AC-01..AC-11`)
- `RULE-01` Vanilla HTML/CSS/JS only (0 external libs/CDNs) | `RULE-02` Pure DOM 16×16 CSS Grid (`repeat(16, 1fr)`, no `<canvas>` for board) | `RULE-03` Event delegation (no 256 per-cell listeners) | `RULE-04` Smooth drag + clean release outside grid | `RULE-05` Palette + `<input type="color">` + Eraser | `RULE-06` Grouped Undo/Redo + `Ctrl+Z`/`Ctrl+Y` | `RULE-07` New edit clears Redo branch | `RULE-08` Replay from blank grid using separate chronological log | `RULE-09` Speeds `1×`, `2×`, `4×`, live speed swap & Clear-mid-replay safety | `RULE-10` `localStorage` persistence + Clear Board | `RULE-11` Bonus Flood Fill + PNG Export | `RULE-12` Zero console errors & XSS hygiene | `RULE-13` Anti-AI-slop distinct WCAG-verified palette | `RULE-14` `README.md` Q01/Q02 exact-code answers + screenshots + deploy-ready bundle.
