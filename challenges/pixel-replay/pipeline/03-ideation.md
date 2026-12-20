# 03 — Ideation (`IDEA-01..IDEA-10`) & Decision Matrix

| ID | Idea | `RES` | Rubric / Benefit | Size | Rec |
|---|---|---|---|---|---|
| `IDEA-01` | "Cutting-Mat Riso Atelier" pine-green studio desk + archival proof-sheet 16×16 CSS Grid | RES-01,02 | Distinct non-AI-slop aesthetic | S | Core |
| `IDEA-02` | Strictly delegated pointer painting (`setPointerCapture` + `elementFromPoint` + `window` safety release) | RES-03 | `SS-02`, `SS-04` (0 per-cell listeners) | S | Core |
| `IDEA-03` | Per-stroke `strokeSeen` `Map<index, { before, after }>` preserving initial color on cell revisit | RES-03 | `SS-06` Q01, grouped Undo/Redo | S | Core |
| `IDEA-04` | Separate chronological `replayLog` array + monotonic `runId` timer cancellation (live speed swap & Clear-during-replay safety) | RES-06 | `SS-03`, `SS-06` Q02 | S | Core |
| `IDEA-05` | Curated 16-color ceramic/risograph swatch palette + `<input type="color">` picker + hex readout | RES-01,02 | `SS-03`, `SS-07` #3 | S | Core |
| `IDEA-06` | Iterative 4-connected BFS Paint Bucket (Flood Fill) recorded as 1 grouped stroke | RES-05 | `SS-07` #9 Bonus | S | Bonus |
| `IDEA-07` | Crisp `256×256` (`16×`) PNG Export via offscreen `<canvas>` `toBlob` (`imageSmoothingEnabled = false`) | RES-04 | `SS-07` #9 Bonus | S | Bonus |
| `IDEA-08` | Taste-first sample pixel artwork ("Riso Tulip") loaded ONLY on empty fresh visit (never overwrites cleared/saved `localStorage`) | RES-01 | Instant Replay/Undo demo on first open | S | Polish |
| `IDEA-09` | Live History Strip showing stroke count, filled pixels, Undo/Redo depth, replay progress bar & `(X, Y)` coordinate readout | RES-02,06 | Studio craft & judge clarity | S | Polish |
| `IDEA-10` | Keyboard shortcuts (`Ctrl+Z`/`Ctrl+Y`/`Ctrl+Shift+Z`, `B`, `E`, `G`) + `aria-live` status toasts + `localStorage` fallback banner | RES-06 | A11y & reliability | S | Core |

### Decision Matrix (Scale 1–5)
| Concept | CP/Rubric Fit (30%) | Distinct vs Prior 3 (25%) | Anti-Slop Craft (25%) | Reliability (20%) | Total |
|---|---|---|---|---|---|
| Plain White Grid | 4 | 2 | 2 | 5 | 3.20 |
| **Cutting-Mat Riso Atelier (Winner)** | **5** | **5** | **5** | **5** | **5.00** |
| Dark Neon Pixel Editor | 4 | 1 | 2 | 4 | 2.75 |
