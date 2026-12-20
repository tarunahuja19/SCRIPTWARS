# Phase 5 — Developer Notes (`gatecraft-lite`)

## 1. Files Created
Under `c:\Users\TARUN\OneDrive\Desktop\SCRIPTWARS\challenges\gatecraft-lite\`:
- `inputs/screenshot-manifest.md` — `SS-01..SS-08` routing manifest
- `inputs/extracted-brief.md` — verbatim transcription of `SS-01..SS-08`
- `pipeline/01-initial-plan.md` — Phase 1 orchestration plan
- `pipeline/02-research.md` — `RES-01..RES-12` with cited URLs
- `pipeline/03-ideation.md` — `IDEA-01..IDEA-17` & Concept B winner (4.90/5)
- `pipeline/04-master-plan.md` — Integrated Master Plan, 100% Traceability, locked §§4–7 (`RULE-01..RULE-15`, `AC-01..AC-14`)
- `src/index.html` — semantic HTML5 shell, classic `<script defer>` tags, zero external URLs, zero inline handlers
- `src/styles.css` — Midnight Bench matte OLED-dark UI with WCAG-verified color tokens (`#0E1012`, `#14171B`, `#1B1F25`, `#262B33`, `#5D6B80`, `#E6EDF3`, `#8B949E`, `#2DD4FF`, `#5C6B7F`, `#2C3540`, `#FF6B1A`, `#FF5252`)
- `src/js/constants.js` — `40×24` grid (`CELL = 24`), `GATE_DEFS` (9 types), limits, reserved IDs, storage key
- `src/js/symbols.js` — pure ANSI/IEEE Std 91/91a SVG element descriptors + palette icons + `TRUTH_TABLES`
- `src/js/state.js` — directed graph Maps/Sets, collision-safe ID allocators, bounds clamping, cascading `deleteGate`, `deleteWire`, monotonic Undo/Redo snapshots
- `src/js/sim.js` — double-buffered `stepSimulation(state)`, `evaluateGate`, `propagateFromGate`, `CLOCK` Phase-2 counter updates, `STABLE`/`PROP`/`OSC` chip logic, 1-hop `toggleInputGate`
- `src/js/storage.js` — strict `validateCircuitJSON`, `importCircuitIntoState` (safe suffix scan + `usedPinIds` guard), `localStorage` fallback handling (`QuotaExceededError`, `NS_ERROR_DOM_QUOTA_REACHED`, legacy `22`/`1014`, `SecurityError`), `Blob` JSON export
- `src/js/presets.js` — 3 pre-settled presets (`sr-latch`, `half-adder`, `ring-osc`)
- `src/js/renderer.js` — pure retained-mode `<svg>` renderer (`document.createElementNS`), feedback-aware orthogonal Manhattan router, `16px` wire hit overlay, `r=11` pin click targets, hardware Toggle/Clock/LED bezels, zero `innerHTML`
- `src/js/timing.js` — collapsible live square-wave SVG Timing Diagram (48-tick window, up to 6 probes)
- `src/js/app.js` — Pointer Events controller (`getScreenCTM().inverse()` + `DOMPoint`, `setPointerCapture`, `4px` click/drag split), transport loop, keyboard shortcuts, Inspector & Truth Table, `aria-live` toast + `role="alert"` banner
- `src/README.md` — Q1/Q2 answers referencing actual code, full JSON schema, deployment instructions (no fabricated live URL), screenshot section ready for live browser captures
- `tests/sim.test.cjs` — 25 automated Node v22 tests (`node:test` + `node:assert/strict`, incl. `app.js` `vm` integration test)

## 2. Documented Deviation from `SS-04` Snippet
- `state.wires` is keyed by `wireId` (with `state.inputPinToWire: Map<toPinId, wireId>` and `state.outputPinToWires: Map<fromPinId, Set<wireId>>`) rather than `wires.get(pinId)` directly, enabling clean individual wire deletion, fan-out tracking, and O(1) multi-drive detection.
- `evaluateGate(gate, inputs, nextClockTicks)` takes the full `gate` object plus optional `nextClockTicks` Map so `CLOCK` gates compute their next `tickCounter` inside Phase 1 without mutating state before Phase 2.
- `stepSimulation(state)` iterates `state.gates.values()`.

## 3. Environment & Dependencies
- **Runtime dependencies:** None (`0` npm packages, `0` CDNs, `0` external fonts/scripts/stylesheets).
- **Build step:** None — `challenges/gatecraft-lite/src/` is directly deployable as a static site and also works directly over `file://`.
- **Test runtime:** Node `v22.18.0` built-in `node:test` and `node:assert/strict`.

## 4. Inline Fixes Applied During Build
1. `app.js` `commitLabel`: avoided rebuilding `els.inspectorBody` on `blur` so clicking Inspector buttons immediately after editing a label is not dropped.
2. `index.html` `#timingSvg`: changed `preserveAspectRatio` from `none` to `xMidYMid meet` so waveform text labels never stretch on panel collapse/resize.
3. `styles.css` `.topbar` / `.btn`: tightened horizontal padding (`gap: 6px`, `padding: 0 7px`) for generous margin at `1280×720` across OS font metrics.

## 5. Run & Preview Entry Points
- **Direct file preview:** open `challenges/gatecraft-lite/src/index.html` in a browser (`file://` compatible).
- **Local HTTP server (Node v22, zero deps):**
  ```powershell
  node -e "const h=require('http'),f=require('fs'),p=require('path');const d='c:/Users/TARUN/OneDrive/Desktop/SCRIPTWARS/challenges/gatecraft-lite/src';const m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};h.createServer((q,s)=>{const u=(q.url==='/'?'/index.html':q.url.split('?')[0]);const fp=p.resolve(d,'.'+u);if(!fp.startsWith(p.resolve(d)))return s.writeHead(403).end();f.readFile(fp,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream'}).end(b))}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'))"
  ```
- **Unit test command:**
  ```powershell
  node --test challenges/gatecraft-lite/tests/sim.test.cjs
  ```

## 6. Acceptance Criteria Mapping
- `AC-01`..`AC-14`: Implemented in `src/`, covered by 25/25 Node tests in `tests/sim.test.cjs` (including end-to-end `app.js` `vm` controller integration) and Round 2 live headless Chrome CDP checks (21/21, 0 console errors/warnings/exceptions across HTTP, `storageFallbackMode`, and `file://`). Real PNG captures refreshed in Round 2 under `src/docs/screenshots/` and embedded in `src/README.md`.

## 7. Review Fixes Applied (Post-Audit)
1. `renderer.js`: Rebuild gate `<g>` DOM whenever a reused gate ID changes `type`, `inputPinIds`, or `outputPinId` (fixes stale `NOR` symbols rendered for `XOR`/`AND`/`NOT` after switching presets or importing JSON).
2. `renderer.js`: Route self-loop wires cleanly below gate bodies when `gy < 2`; flip `refText` below gate plate when `gy === 0`; keep `pin-hit` `aria-label` synced on rename; add `ev.stopPropagation()` on `wire-hit` `keydown`; expose `setModeActive(active)`.
3. `app.js`: Stop propagation on `Delete`/`Backspace` inside `handleGateKeyDown` (fixes double-deleting selected + focused gate); do not hijack `Space` on focused buttons/links/`role="button"`; blur inputs on `Esc`; update Inspector values in-place during playback (`updateInspectorLiveValues()`) so editing inputs/buttons are not destroyed at `10–20 Hz`; match `labelInput.maxLength = C.MAX_LABEL_LEN`; add 5 MB import file size guard; toggle `renderer.setModeActive(...)`.
4. `storage.js`: Reject `CLOCK.tickCounter >= halfPeriodTicks` strictly (no silent `% hp` wrap); align `meta.nextGateSeq`/`nextWireSeq`/`tick` validation with JS safe integers (`Number.isSafeInteger(val) && val >= 0`) so `U999999999`/`W999999999`/`meta.tick=999999999` + edit/step always round-trip cleanly on reload.
5. `timing.js`: Deduplicate repeated `recordTick` calls at the same tick; add `padY = 4` bottom breathing room.
6. `styles.css`: Suppress wire red-hover and disable `wire-hit` pointer events while placing/wiring (`.is-mode-active`); add `@media (max-width: 1200px)` horizontal scroll on `.topbar` so controls stay reachable at `1024px`; hide `.brand-tag` below `1080px`; add `flex: 0 0 auto` to `.keycap`.
7. `index.html`: Add inline SVG data-URI favicon to eliminate `/favicon.ico` 404 console error.
8. `src/docs/screenshots/`: Captured live `1280×720` PNG screenshots (`sr-latch.png`, `half-adder.png`, `ring-osc-timing.png`) and linked them in `src/README.md`.

## 8. Round 2 Guard Audit Fixes Applied
1. **Contrast & Cleanup (`styles.css`, `index.html`, `symbols.js`, `renderer.js`, `state.js`):** LOW `.switch-puck` darkened to `#2C3540` with `#5C6B7F` stroke and `#E6EDF3` `.switch-val` (`10.51:1`); `.ruler-label` raised to `#8B949E` (`6.20:1`); `--border-ui` raised to `#5D6B80` (`3.06:1` on `#1B1F25`); `.out-active` applied to gate internal output leads (excluding `LED`); removed unused `dynamic.ledRing`, `dynamic.outLeadActive`, and `state.selectedWireId`.
2. **Safe-Integer Overflow (`constants.js`, `storage.js`, `state.js`, `sim.js`):** `MAX_SEQ = Number.MAX_SAFE_INTEGER`; `meta.nextGateSeq`/`nextWireSeq`/`tick` validated as `Number.isSafeInteger(val) && val >= 0`; `extractTrailingNumber` guarded with `< Number.MAX_SAFE_INTEGER`; safe wrap at `Number.MAX_SAFE_INTEGER` in `allocateGateId`, `allocateWireId`, and `stepSimulation`.
3. **Fallback Banner (`app.js`):** Guard `hideAlert()` on valid JSON import with `if (!storageFallbackMode)` and restore `storageFallbackMessage` if a prior bad import replaced it.
4. **Interaction & History (`app.js`, `renderer.js`):** Guard `'s'`/`'.'` with `!ev.ctrlKey && !ev.metaKey && !ev.altKey`; track `cancelLabel` on `Escape` in `inspLabelInput`; call `renderer.render(state)` when palette click clears `pendingWireFrom`; stop propagation and cancel placement on existing gate-body `pointerdown`; clear `placingType`, ghost, draft wire, and reset timing in `performUndo`/`performRedo`; preserve `Math.max(oldSeq, importedSeq)` in `loadPresetCircuit` and JSON import; handle `Delete`/`Backspace` on focused `.wire-hit`.
5. **Hardening & Polish (`storage.js`, `state.js`, `app.js`, `renderer.js`, `timing.js`):** Reject empty/whitespace labels + defensive `gate.id` fallback; validate `inspClockPeriod` with `/^\d+$/`; reject `INPUT` `state` vs `outputValue` mismatches; reject `\0`/control characters in IDs; include all 6 `RESERVED_IDS` in `hasReservedOwnKey`; clamp self-loop/feedback detours to `[3..BOARD_WIDTH-3]`; show `.wire-mid-dot` strictly at fan-out >= 2 branch junctions (slate LOW / cyan HIGH); re-anchor draft wire when switching `pendingWireFrom` between output pins; color historical timing waveform segments accurately (cyan HIGH/edges, slate LOW).
6. **Submission Staging (`08-submission/`):** Staged identical static copy of `src/` in `08-submission/site/`, authored `DEPLOY.md` and `SUBMISSION-CHECKLIST.md`.

## 9. Round 3 Adversarial Review Fixes Applied
1. **Orphaned Draft Wire (`app.js`):** `removeGateWithToast` now calls `renderer.hideDraftWire()` when deleting the gate that owned `state.pendingWireFrom`, preventing stuck dashed orange draft wires.
2. **Stale `dragCtx` Cancellation (`app.js`):** Added `cancelActiveDrag()` and invoked it across `performUndo`, `performRedo`, `removeGateWithToast` (when deleting the dragged gate), palette clicks, `loadPresetCircuit`, valid JSON import, and `btnClear` so mid-drag state replacements never leak stale moves or Undo snapshots.
3. **Partial Storage Failure Message Refresh (`app.js`):** Updated `persistImmediate()` to refresh the amber alert whenever the failure message changes (`!wasFallback || prevMessage !== res.error`), so a `quota` → `security` transition updates the visible banner instead of showing a stale error string.
4. **Visible Edge-Pin Detours (`index.html`, `renderer.js`):** Expanded `#circuitSvg` `viewBox` from `0 0 960 576` to `-18 0 996 576` and moved edge detour limits from `[3..957]` (hidden underneath opaque `.gate-plate` rects) to `[-12..972]` (staggered `-6`/`966` for bottom-to-top cross-wires) so `gx=0` and `gx=36..37` edge pins and self-loop/feedback wires are fully visible and clickable.
5. **Exact Sharp-Tee Fan-Out Junctions (`renderer.js`):** Precomputed `activeJunctions`, rendered crisp `90°` first corners (`sharpFirstCorner`) on shared branch turns, and increased `.wire-mid-dot` radius from `2.5` to `3` so dots sit centered on wire intersections with zero rounded-corner gap.
6. **Full-Width Latest Timing Sample (`timing.js`):** Changed `stepW` to `plotW / C.TIMING_HISTORY_LEN` and plotted `i = 0..samples.length - 1` so the latest sample (including in a full 48-tick rolling window) fills its horizontal slot flush to `x = 950.0` instead of ending in a zero-width vertical spike.
7. **Negative-Zero Hygiene (`storage.js`) & `app.js` Integration Test (`tests/sim.test.cjs`):** Normalized `-0` to `0` on `meta.tick`; added test #25 running all 9 classic scripts inside Node `vm` against a lightweight DOM mock (25/25 PASS). Re-synced `08-submission/site/` byte-identically.

## 10. Minimalist Floating Slate PCB Lab UI Redesign (`SS-05` Dark-Mode Preserved)
- **Constraint check:** `SS-05` requires *"Crisp dark-mode IDE layout with clear visual state indicators for HIGH (1) vs. LOW (0) signals"* — kept dark-mode and pure Vanilla HTML/CSS/JS with zero external libs/fonts/CDNs, double-buffered tick engine untouched, and `viewBox="-18 0 996 576"` preserved.
- **`src/index.html`:** Rounded SVG brand mark/favicon and `.preset-group` capsule wrapper around demo preset buttons; all IDs, ARIA, and script order preserved.
- **`src/styles.css`:** Detached floating rounded panels (`padding: 12px; gap: 12px; border-radius: 16px`) on `#090C10` desk framing `#101920` matte slate-teal PCB viewport and `#121820` floating rails (`topbar`, `parts-rail`, `inspector-rail`, collapsible `timing-strip`). Removed nested interior boxes (borderless airy palette rows & open inspector metrics), styled segmented preset capsule switcher, upgraded physical insulated jumper wires (drop shadows, outer jacket, glowing `#4CE0FF` HIGH core + animated glossy pulse dashes honoring `prefers-reduced-motion`), floating silkscreen gates, pill toggle switch, oscilloscope clock, and domed glass LEDs.
- **`src/js/symbols.js`:** Rounded pill toggle rail (`rx="13"`), rounded mini oscilloscope screen (`rx="8"`), LED outer bezel (`r="15.5"`), lens (`r="11"`), glossy `.led-glint` ellipse, and matching rounded palette icons. All pin coordinates unchanged.
- **`src/js/renderer.js`:** Replaced cross-grid lines with perfboard dot-matrix holes (`grid-dot-minor` / `grid-dot-major`) and clean edge rulers; added dedicated `layers.wireShadows` `<g>` behind `layers.wires` so shadows stay under every wire jacket; appended `wire-spec` strictly as `children[4]` keeping `[halo, line, dot, hit, spec]` order (preserving `sim.test.cjs` test #21 dot check at `children[2]`); rounded gate silkscreen plates (`rx="10"`), circular toggle puck (`r="9.5"`), rounded clock track/fill (`rx="2"`), and rounded output pip (`rx="4"`). Avoided `ledRing` identifier (named `halo`).
- **`tests/sim.test.cjs`:** Updated test #14 token assertions to the Minimalist Floating Slate PCB Lab hex tokens (`#090C10`, `#101920`, `#121820`, `#1A222D`, `#5E7087`, `#E8EEF5`, `#94A2B3`, `#4CE0FF`, `#5C6D81`, `#F5A524`, `#FF6B6B`); all other 24 tests unchanged.
- **Captures:** Fresh `1440×820` screenshots written to `src/docs/screenshots/workbench-sr-latch.png` and `src/docs/screenshots/workbench-ring-timing.png`, embedded in `src/README.md`, and mirrored byte-identically to `08-submission/site/`.

## 11. Minimalist Dark Black ("Obsidian Carbon") & Large Left Panel Polish
- **`src/styles.css` & `src/index.html`:** Replaced navy/slate tones with true minimalist dark black (`#000000` desk, `#050506` canvas, `#0A0A0C` floating islands, `#16161A` controls, `#1C1C22` subtle hairlines, `#636973` `border-ui`/LOW, `#F0F2F5` text, `#969BA4` muted, `#4CE0FF` HIGH, `#F5A524` amber, `#FF6B6B` danger); matched brand mark/favicon SVGs.
- **Large Left `PARTS` Rail:** Widened `--parts-w` from `186px` → `236px`, enlarged `.palette-icon` (`54×28px`, bolder strokes), `.palette-name` (`13.5px`), `.palette-sub` (`11px`), `.palette-item` (`45px` height, `13px` gap, left cyan active indicator bar when selected), and `.rail-footer` hints (`11.5px`) — tuned spacing so all 9 items + footer fit cleanly with zero scrollbar at `1440×820` (and `@media (max-height: 760px)` compact fallback).
- **Layout Refinement:** `14px` outer tray & gaps, `54px` topbar, matched `46px` rail headers across both `PARTS` and `INSPECTOR` (`222px`), monochrome outlined `STABLE` pill, bold `17px` inspector stat metrics, `36px` `TIMING` strip header, removed muddy box shadows around flat obsidian panels.
- **`tests/sim.test.cjs`:** Updated test #14 token assertions to the Obsidian Carbon hex tokens; all other 24 tests untouched.
- **Left `PARTS` Sidebar Upgrade (pure CSS, zero JS changes):** Replaced plain stacked list rows with tactile `#111115` hardware cards, recessed `#050507` icon wells, right-aligned dimension pill badges (`3×2` / `4×2` / `2×2`), hairline section divider headings (`I/O & TIMING` / `LOGIC GATES`), wide strips for `I/O & TIMING`, and a balanced `2×3` tile grid for `LOGIC GATES` (`--parts-w: 242px`) with recessed `#070709` footer and zero scrollbar at `1440×820`.
