# PixelReplay — 16×16 Craftroom Pixel Studio

A zero-dependency Vanilla HTML, CSS, and JavaScript pixel art editor built on a pure DOM **16×16 CSS Grid** (`grid-template-columns: repeat(16, 1fr)`), featuring delegated click-and-drag painting, a grouped branching Undo/Redo stack, animated chronological Time-Lapse Replay (`1×`, `2×`, `4×`), `localStorage` persistence, and both optional bonuses (**Flood Fill / Paint Bucket** and **crisp 256×256 PNG Export**).

Styled as a **Sunny Craftroom Whiteboard** — pastel sky graph-paper background (`#EEF4FA`) with gently moving inline-SVG doodles (pencil, paintbrush, palette, sparkles, dashed ring, plus smiley cloud & pixel heart centered in the rounded header, all respecting `prefers-reduced-motion`), a glossy **left-side whiteboard** mounted with **4 cute brown slotted corner screws**, and **4 separate right-side pastel stationery tool cards** (`Tools` blueberry, `Ink Palette` plum, `History` honey, `Time-Lapse Replay` peach-caramel) — zero dark AI red/green anywhere, offline-safe rounded fonts, full widescreen horizontal layout (`max-width: 1680px`).

![PixelReplay studio with sample Riso Tulip artwork](docs/screenshots/studio-home.png)

![Time-Lapse Replay in progress with tools locked, live progress bar, and Stop Replay active](docs/screenshots/replay-active.png)

## Features
- **Pure DOM 16×16 CSS Grid (`js/app.js`, `styles.css`):** `256` `role="gridcell"` divs with `data-index`, `data-row`, and `data-col`, driven by a single set of delegated pointer listeners on `#pixel-grid` (`setPointerCapture` + `document.elementFromPoint` + `window` `pointerup`/`pointercancel`/`blur` safety net).
- **Brush, Eraser, Palette & Custom Picker:** 16-color ceramic/risograph swatch palette, `<input type="color">` picker with hex readout, and Eraser tool.
- **Branching Undo / Redo (`js/history.js`):** Grouped per-stroke `undoStack` and `redoStack` (`Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z`) that automatically clear `redoStack` whenever a new edit is committed after undoing.
- **Time-Lapse Replay (`1×`, `2×`, `4×`):** Redraws from a blank sheet using a separate chronological `replayLog`, locking edit controls while keeping speed controls, **Stop Replay**, and **Clear Board** responsive.
- **Persistence & Clear Board (`js/storage.js`):** Schema-validated `localStorage` auto-save (`pixelreplay.v1.state`) with graceful fallback banners on `QuotaExceededError` / `SecurityError` / corrupt JSON. First-time empty visits load a starter "Riso Tulip" sprite so Replay and Undo work immediately.
- **Bonus Tools:**
  - **Paint Bucket (Flood Fill):** Iterative 4-connected BFS fill (zero recursion) recorded as one undoable stroke.
  - **Export PNG (`js/exporter.js`):** Renders onto an offscreen `256×256` (`16×`) `<canvas>` with `imageSmoothingEnabled = false` and downloads a lossless transparent PNG via `canvas.toBlob()`.

## Data Structures (`js/history.js`)
```js
state = {
  cells: Array(256),        // null | '#RRGGBB'
  undoStack: [              // grouped strokes (max 200)
    {
      id: 4,
      tool: 'brush',        // 'brush' | 'eraser' | 'fill' | 'clear'
      color: '#C83E2B',     // null for eraser/clear
      changes: [
        { index: 0, before: null, after: '#C83E2B' }
      ]
    }
  ],
  redoStack: [],            // popped strokes; reset to [] on new edit
  replayLog: [              // separate flat chronological log for Replay
    { strokeId: 4, index: 0, color: '#C83E2B', tool: 'brush' }
  ],
  nextStrokeId: 5,
  activeStroke: null        // { tool, color, seen: Map<index, { index, before, after }> }
}
```

## Question 01 — What Is Pushed to `undoStack` on a 5-Cell Drag & How Revisits Preserve Original Color
When you press down on `#pixel-grid`, `onGridPointerDown()` calls `History.beginStroke(state, activeTool, activeColor)`, creating `state.activeStroke = { tool, color, seen: new Map() }`.

As you drag across 5 cells, `applyStrokeCell(state, index)` updates `state.cells[index]` immediately and checks `stroke.seen.get(index)`:
- **First visit to a cell:** Inserts `{ index, before: current, after: target }` into `stroke.seen`, locking in the cell's true pre-stroke color (`before`).
- **Second visit to the same cell during the same drag:** Only updates `entry.after = target` — it **never** overwrites `entry.before`.

When you release the pointer (inside or outside the grid), `finishPointerStroke()` calls `History.commitStroke(state)`, which converts the deduplicated `stroke.seen` Map (dropping any no-op cell where `before === after`) into **one single grouped stroke object** containing the 5 `{ index, before, after }` entries, pushes it onto `state.undoStack`, appends the 5 atomic steps to `state.replayLog`, and clears `state.redoStack = []`. One `Ctrl+Z` cleanly restores all 5 cells to their exact original pre-drag colors.

## Question 02 — Replay Log Source, Live Speed Changes & Clear Board Mid-Replay
Replay reads from a **separate flat array**, `state.replayLog` — copied into `replay.snapshot = state.replayLog.slice()` inside `startReplay()` (`js/app.js`) — rather than reading or mutating `undoStack` directly. Each entry is `{ strokeId, index, color, tool }`, so `undoStack` remains untouched while the grid blanks and redraws cell by cell. `undo()`, `redo()`, and `applyClearBoard()` keep `replayLog` in sync via `rebuildReplayLog(state)` (and `storage.js` rebuilds from the last `'clear'` stroke on reload).

- **Changing speed (`1×`, `2×`, `4×`) while Replay is running:** `setReplaySpeed(nextSpeed)` updates `replay.speed`, cancels the pending `window.clearTimeout(replay.timerId)`, and immediately calls `scheduleNextReplayStep(replay.runId)` with the new delay (`96ms`, `48ms`, or `24ms`). The cursor stays right where it is — no duplicate timers, no restart.
- **Hitting Clear Board while Replay is running:** `handleClear()` checks `replay.active` first and calls `stopReplay(false)`, which cancels `replay.timerId`, increments `replay.runId` (invalidating any in-flight callback), resets `replay.cursor` and `replay.snapshot`, clears `is-replaying`, and re-enables editing controls. It then calls `History.applyClearBoard(state)` to clear all 256 cells, commit a single undoable `'clear'` stroke, reset `state.replayLog = []`, and persist to `localStorage`.

## Running Locally & Tests
Open `index.html` directly in any browser (works cleanly over `file://`), or serve `src/` over localhost.

From `challenges/pixel-replay/`:
```powershell
node --test tests/pixel-replay.test.cjs
```

## Deployment
Pure static site with zero build step. Publish `src/` (or `../08-submission/site/`) to Vercel, Netlify Drop, or GitHub Pages — see `../08-submission/DEPLOY.md`. No live URL is fabricated here; deploy with your own hosting account.
