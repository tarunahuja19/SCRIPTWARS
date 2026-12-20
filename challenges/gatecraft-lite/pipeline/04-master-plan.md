# Phase 4 — Integrated Master Plan (`gatecraft-lite`)

## 1. Selected Concept
**Concept B — "Midnight Bench" (4.90/5):** Matte OLED-dark precision digital logic bench implemented in pure Vanilla HTML5, CSS3, and ES6+ JavaScript using classic `<script defer>` dual-env UMD-lite modules under `challenges/gatecraft-lite/src/` (zero build step, zero external dependencies, works identically on `file://`, `http://localhost`, and Node v22 `require()`).

---

## 2. 100% Traceability Matrix — Research (`RES-01`..`RES-12`)

| ID | Summary | Status | Master Plan Section / File |
|---|---|---|---|
| `RES-01` | Awwwards hardware/synth/blueprint references | Adopted | §4 Visual System, `styles.css`, `renderer.js`, `timing.js` |
| `RES-02` | `ui-ux-pro-max` matte OLED-dark tokens & zero-cliché rules | Adopted | §4 Visual System, `styles.css` |
| `RES-03` | Pure retained-mode `<svg>` over Canvas for ≤1,000 nodes | Adopted | §5 `renderer.js`, `index.html` |
| `RES-04` | Pointer Events + `getScreenCTM().inverse()` + `DOMPoint` + `setPointerCapture` | Adopted | `app.js` pointer controller |
| `RES-05` | ANSI/IEEE Std 91/91a gate symbols | Adopted | `symbols.js`, `renderer.js` |
| `RES-06` | NOR SR-Latch physics & double-buffered evaluation | Adopted | §5 `sim.js`, `presets.js`, `src/README.md` |
| `RES-07` | WCAG 1.4.1 / 1.4.11 & Okabe-Ito contrast-verified palette | Adopted | §4 `styles.css`, `renderer.js`, `tests/sim.test.cjs` |
| `RES-08` | `16px` transparent SVG wire hit overlay + `r="11"` pin targets | Adopted | `renderer.js`, `styles.css` |
| `RES-09` | `localStorage` quota/security fallback & `Blob`/`revokeObjectURL` JSON export | Adopted | `storage.js`, `app.js` |
| `RES-10` | `file://` traps: no `crypto.randomUUID()`, no ES modules | Adopted | Classic `<script defer>` UMD-lite architecture, `state.js` |
| `RES-11` | Logic simulator UX (Logisim, CircuitVerse, Digital, Digisim) | Adopted | `presets.js`, `app.js` Inspector & Truth Table |
| `RES-12` | Accessibility & UX (`aria-label`, `aria-live`, `role="alert"`, focus rings, reduced motion, Undo) | Adopted | `index.html`, `styles.css`, `app.js` |

## 3. 100% Traceability Matrix — Ideas (`IDEA-01`..`IDEA-17`)

| ID | Summary | Status | Master Plan Target |
|---|---|---|---|
| `IDEA-01` | Matte OLED-dark hardware instrument UI | Selected (Core) | `styles.css`, `index.html` |
| `IDEA-02` | Pure `<svg>` `40×24` fixed grid (`960×576`) | Selected (Core) | `constants.js`, `renderer.js` |
| `IDEA-03` | ANSI/IEEE Std 91/91a symbols + hardware blocks | Selected (Core) | `symbols.js`, `renderer.js` |
| `IDEA-04` | Pointer Events + `getScreenCTM().inverse()` + `4px` click/drag split | Selected (Core) | `app.js` |
| `IDEA-05` | Contrast-verified Cyan/Slate + redundant width/fill/pip cues | Selected (Core) | `styles.css`, `renderer.js` |
| `IDEA-06` | `16px` wire hit overlay + `r="11"` pin hit targets | Selected (Core) | `renderer.js` |
| `IDEA-07` | Feedback-aware orthogonal PCB wire routing | Selected (Core) | `renderer.js` |
| `IDEA-08` | Double-buffered `stepSimulation` + `STABLE`/`PROP`/`OSC` chip | Selected (Core) | `sim.js` |
| `IDEA-09` | Synchronous 1-hop `toggleInputGate` (zero recursion) | Selected (Core) | `sim.js` |
| `IDEA-10` | `CLOCK` component (`halfPeriodTicks` 1..64) | Selected (Bonus) | `constants.js`, `sim.js`, `symbols.js` |
| `IDEA-11` | Undo/Redo stack (max 50), monotonic seq counters | Selected (Bonus) | `state.js`, `app.js` |
| `IDEA-12` | Collapsible live square-wave Timing Diagram (`116px`) | Selected (Bonus) | `timing.js`, `app.js` |
| `IDEA-13` | Collapsible right Inspector + live Truth Table | Selected (Core) | `index.html`, `symbols.js`, `app.js` |
| `IDEA-14` | Strict JSON validator, reserved ID & collision guards, fallback banner | Selected (Core) | `storage.js`, `state.js` |
| `IDEA-15` | 3 pre-settled presets (`SR-Latch`, `Half Adder`, `Ring Oscillator`) | Selected (Core) | `presets.js` |
| `IDEA-16` | IEC rectangular toggle + marquee/copy-paste | Deferred | Deferred to keep Lite bundle focused & clean |
| `IDEA-17` | Keyboard shortcuts, focus rings, ARIA live/alert (netlist drawer deferred) | Selected (Core subset) | `index.html`, `styles.css`, `app.js` |

---

## 4. Visual System Tokens (`styles.css`) — Node-Verified WCAG Ratios
- `--bg-canvas: #0E1012` | `--bg-panel: #14171B` | `--bg-control: #1B1F25`
- `--border-subtle: #262B33` (decorative dividers only) | `--border-ui: #5D6B80` (`3.06:1` on `#1B1F25`, `3.32:1` on `#14171B`, interactive control borders) | Radius: `2px`
- `--text-primary: #E6EDF3` (`14.00–16.13:1`) | `--text-muted: #8B949E` (`5.38–6.20:1`, `.ruler-label`, `"0"` pip text)
- `--sig-high: #2DD4FF` (`10.87:1` on `#0E1012`, `3px` stroke, filled pin, `"1"` pip text in `#0E1012`, `.sym-lead.out-active` when HIGH)
- `--sig-low: #5C6B7F` (`3.51:1` on `#0E1012`, `3.31:1` on `#14171B`, `3.10:1` vs `#2DD4FF`, `2px` stroke, hollow pin, `"0"` pip text in `#8B949E`); LOW `.switch-puck` fill `#2C3540` with `#5C6B7F` stroke (`3.58:1` vs rail) and `#E6EDF3` `.switch-val` (`10.51:1`, `7.08:1` puck vs HIGH cyan)
- `--accent-amber: #FF6B1A` (`6.69:1` on `#0E1012`, `5.81:1` on `#1B1F25`) | `--danger: #FF5252` (`5.97:1` on `#0E1012`)
- `--font-mono: "Cascadia Mono","SFMono-Regular",ui-monospace,Consolas,monospace;` | `--font-ui: "Segoe UI",system-ui,-apple-system,sans-serif;`
- Layout (`100dvh`, 0 horizontal scroll at `1280×720`+): `48px` top transport bar | `180px` left parts rail (collapsible) | `flex: 1` fixed-grid SVG (`viewBox="-18 0 996 576"`, `0..960` grid with `18px` side gutter for unclipped edge pins & detours) | `196px` right Inspector+Truth Table (collapsible) | `116px` bottom Timing strip (collapsed by default).

---

## 5. Exact Technical Contracts (`constants.js`, `state.js`, `sim.js`, `storage.js`, `presets.js`)
- `GRID_COLS = 40`, `GRID_ROWS = 24`, `CELL = 24` (`960×576`).
- Gate footprints & pin offsets (local px):
  - `AND, OR, XOR, NOR, NAND`: `w=4, h=2` (`96×48px`), `in0=(0,12)`, `in1=(0,36)`, `out=(96,24)`
  - `NOT`: `w=3, h=2` (`72×48px`), `in0=(0,24)`, `out=(72,24)`
  - `INPUT`, `CLOCK`: `w=3, h=2` (`72×48px`), `out=(72,24)`
  - `LED`: `w=2, h=2` (`48×48px`), `in0=(0,24)`
  - Bounds clamp on place/drag: `0 <= gx <= GRID_COLS - def.w`, `0 <= gy <= GRID_ROWS - def.h`.
  - Pin click target: invisible `<circle r="11">` (`22px` diameter).
- Graph State (`state.js`):
  - `gates`: `Map<gateId, { id, type, label, gx, gy, inputPinIds, outputPinId, outputValue, state?, halfPeriodTicks?, tickCounter? }>`
  - `wires`: `Map<wireId, { id, fromGateId, fromPinId, toGateId, toPinId, value }>`
  - `inputPinToWire: Map<toPinId, wireId>` | `outputPinToWires: Map<fromPinId, Set<wireId>>`
  - `nextGateSeq = 1`, `nextWireSeq = 1`, `tick = 0`, `recentStates = []` (last 16 serialized gate-output bitstrings for `OSC` detection).
  - Deterministic pin IDs `${gateId}:in:${i}` / `${gateId}:out`. `allocateGateId()` / `allocateWireId()` loop `while (true)` incrementing counters (wrapping safely only at `Number.MAX_SAFE_INTEGER`) until candidate & pins are non-reserved and conflict-free. On JSON import, scan IDs matching `/(\d+)$/` with `Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER`, take `Math.max(metaSeq, maxSuffix + 1)`, keep `usedPinIds` check inside `while`. Preset loads and imports preserve `Math.max(oldSeq, importedSeq)`.
- Simulation (`sim.js` — explicit documented deviation from `SS-04` snippet: `wires` keyed by `wireId` + `inputPinToWire` index vs `wires.get(pinId)`, and `evaluateGate(gate, inputs, nextClockTicks)` vs `evaluateGate(gate.type, inputs)`, iterating `state.gates.values()`):
  - Phase 1 reads previous tick only (`nextStates` + `nextClockTicks` Maps, zero mutations).
  - `INPUT` returns `gate.state ? 1 : 0`. `CLOCK` holds until `gate.tickCounter + 1 >= gate.halfPeriodTicks` (default `2`), toggles `outputValue` & sets `nextClockTicks` to `0`, else increments `tickCounter`; freezes when paused. `LED` returns `inputs[0] ? 1 : 0`.
  - Phase 2 commits simultaneously via `propagateFromGate(gateId, outputVal, state)`, applies `nextClockTicks`, increments `state.tick`, computes status chip (`changedCount === 0` → `STABLE`, output bitstring in `recentStates` → `OSC`, else `PROP`).
  - Toggle Input click: 1-hop synchronous update of `gate.outputValue` and direct outgoing wires in `outputPinToWires` (zero recursion; never evaluates downstream gates).
- Cascading `deleteGate(gateId)`: collect unique `wireId`s from `inputPinToWire` + `outputPinToWires` into a `Set`; remove each from `inputPinToWire`, upstream `outputPinToWires.get(w.fromPinId)`, `wires`, and `<g data-wire-id>`; remove `gate.outputPinId` from `outputPinToWires`, `gateId` from `gates`, clear `selectedGateId`/`pendingWireFrom`/timing probes, remove `<g data-gate-id>`; push Undo snapshot (never decrementing seq counters); autosave; update inspector/toast (`"Deleted U3 and 3 wires"`).
- Wire delete: removes from `wires`, `inputPinToWire`, upstream `outputPinToWires`, SVG; destination gate re-evaluates next tick.
- Undo/Redo: deep-cloned `{ gates, wires, tick }` snapshots (max 50) for edit mutations only, never decrementing `nextGateSeq`/`nextWireSeq`.
- Persistence (`storage.js`):
  - `localStorage` key: `gatecraft.lite.v1.autosave` (sync `try/catch` on edits, debounced `500ms` during continuous playback; graceful in-memory fallback banner on `SecurityError`/`QuotaExceededError`/`NS_ERROR_DOM_QUOTA_REACHED`).
  - Schema: `{ schemaVersion: 1, meta: { nextGateSeq, nextWireSeq, tick }, gates: [...], wires: [...] }`.
  - Strict validation (reject, do NOT silently clamp on import): valid JSON object, `schemaVersion === 1`, arrays present, `meta.nextGateSeq`/`nextWireSeq`/`tick` non-negative JS safe integers (`Number.isSafeInteger(val) && val >= 0`), allowed `type` enum, finite integer `gx,gy` fitting `[0..GRID_COLS-w]` × `[0..GRID_ROWS-h]`, non-empty trimmed labels (`1..120` chars), `INPUT` `state`/`outputValue` consistency, non-reserved non-empty string IDs without control characters (reject all 6 `RESERVED_IDS`: `__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty` as both own keys and IDs), zero duplicate gate/wire/pin IDs, valid wire `fromGateId`/`toGateId`/pin direction, no dangling refs, no multi-driven input pins, `halfPeriodTicks` integer `1..64`. Render all `label` strings strictly via `textContent`.
- Presets (`presets.js`, pre-settled steady states):
  1. `SR-Latch (2×NOR)`: `S=0, R=0, Q=0, Q̄=1`
  2. `Half Adder`: `A=1, B=0 → SUM=1, CARRY=0`
  3. `Ring Oscillator (3×NOT)`: seeded `{0, 1, 0}`

### File Layout (`challenges/gatecraft-lite/`)
```text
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
  07-guard-report.md
08-submission/
  site/
  DEPLOY.md
  SUBMISSION-CHECKLIST.md
src/
  index.html
  styles.css
  README.md
  js/
    constants.js
    symbols.js
    state.js
    sim.js
    storage.js
    presets.js
    renderer.js
    timing.js
    app.js
tests/
  sim.test.cjs
```

---

## 6. Rules Matrix (`RULE-01`..`RULE-15`)

| Rule | Source | Requirement |
|---|---|---|
| `RULE-01` | `SS-02`, `SS-04` | Pure Vanilla HTML/CSS/JS; zero Fabric.js, Konva, React Flow, graph/UI/CDN libraries. |
| `RULE-02` | `SS-01`, `SS-03` | Fixed-grid workspace using pure `<svg>` + DOM nodes (no external deps). |
| `RULE-03` | `SS-03`, `SS-07#2` | Place, drag, and delete `AND`, `OR`, `NOT`, `XOR`, `INPUT`, and `LED` (plus `NOR`, `NAND`, `CLOCK`). |
| `RULE-04` | `SS-03`, `SS-07#3` | Connect output pin → input pin with visible wire; delete individual wires on click. |
| `RULE-05` | `SS-03`, `SS-05`, `SS-07#4` | Clearly distinguish HIGH (1) and LOW (0) on wires, pins, and LEDs (color + width/fill/pip cues). |
| `RULE-06` | `SS-04`, `SS-07#5` | Double-buffered tick simulation loop (no naive recursive `getOutput()`). |
| `RULE-07` | `SS-03`, `SS-07#5` | Play, Pause, Single-Step, and adjustable Tick Speed controls. |
| `RULE-08` | `SS-03`, `SS-07#6` | Feedback circuits (SR-Latch, Ring Oscillator, self-loop) simulate without stack overflow or freezing. |
| `RULE-09` | `SS-04`, `SS-06`, `SS-07#7` | Deleting a gate cleanly removes all connected wires (state + DOM, incl. self-loops). |
| `RULE-10` | `SS-03`, `SS-07#8` | At least 1 working one-click preset button (3 provided: SR-Latch, Half Adder, Ring Oscillator). |
| `RULE-11` | `SS-03`, `SS-07#9` | Export/re-import circuits as JSON files + auto-save to `localStorage` with graceful fallback. |
| `RULE-12` | `SS-06` | `README.md` answers Q1 & Q2 referencing actual functions/variables + screenshots section. |
| `RULE-13` | Baseline security & `file://` | Zero `innerHTML`/XSS sinks, zero `eval`, reserved ID rejection, no `crypto.randomUUID()`, no `type="module"`. |
| `RULE-14` | `SS-08` item 11 | Validate zero console errors across wiring, deletion, and JSON import/export (including malformed JSON imports). |
| `RULE-15` | `SS-08` item 12 | Document tick-based simulation loop and JSON schema, include real screenshots (or recording) in `README.md`, and prepare static deploy-ready site files + deployment guide (no fabricated live URL). |

---

## 7. Acceptance Criteria (`AC-01`..`AC-14`)

- `AC-01` (`RULE-01`, `RULE-02`): Zero external dependencies/URLs; fixed `40×24` SVG workspace renders crisply at `1280×720` with zero horizontal overflow.
- `AC-02` (`RULE-03`): Place, drag (bounds-clamped), and delete all 9 component types (`AND`, `OR`, `XOR`, `NOR`, `NAND`, `NOT`, `INPUT`, `CLOCK`, `LED`).
- `AC-03` (`RULE-04`): Click output pin → click input pin creates wire (direction-checked, fan-out allowed, multi-drive blocked); clicking wire deletes it immediately with Undo support.
- `AC-04` (`RULE-05`): HIGH (1) vs LOW (0) visibly distinct via cyan `#2DD4FF` (`3px`, filled, `"1"`) vs slate `#5C6B7F` (`2px`, hollow, `"0"`), passing WCAG contrast checks.
- `AC-05` (`RULE-06`, `RULE-07`): Double-buffered `stepSimulation(state)` with Play/Pause, Single-Step, speed slider (`1..20 Hz`), tick counter, and `STABLE`/`PROP`/`OSC` status chip.
- `AC-06` (`RULE-08`): SR-Latch, 3×NOT Ring Oscillator, and self-loop NOT gate run 50–200+ ticks with zero stack overflows or hangs.
- `AC-07` (`RULE-09`): `deleteGate` removes all attached wires (incoming, outgoing, self-loop) from all Maps/Sets and DOM `<g>`, clears selection/pending wire/probes, pushes Undo, autosaves.
- `AC-08` (`RULE-10`): One-click `SR-Latch`, `Half Adder`, and `Ring Osc` presets load pre-settled steady states cleanly.
- `AC-09` (`RULE-11`): `localStorage` autosave + `SecurityError`/`QuotaExceededError` in-memory fallback banner; `Blob` JSON export + strict schema-validated JSON import (no ID collisions even with tampered `meta`).
- `AC-10` (`IDEA-10`, `IDEA-11`, `IDEA-12`): `CLOCK` half-period toggles in Phase 2 only; Undo/Redo (50 cap) preserves monotonic seq counters; collapsible live square-wave Timing Diagram plots probed signals.
- `AC-11` (`RULE-13`): Zero XSS sinks (`textContent` + `createElementNS` only), zero `eval`, reserved ID rejection, works on `file://` and `http://`.
- `AC-12` (`RULE-12`): `src/README.md` answers Q1 & Q2 accurately referencing real code symbols & line flow.
- `AC-13` (`RULE-14`): Zero console errors/warnings across wiring, wire/gate deletion, valid & invalid JSON import, and JSON export.
- `AC-14` (`RULE-15`): `README.md` documents the full JSON schema + tick loop + deployment steps + real preview screenshots section (ready for live capture in next step).

---

## 8. Build Order
1. `constants.js`, `symbols.js`, `state.js`
2. `sim.js`, `storage.js`, `presets.js`
3. `index.html`, `styles.css`, `renderer.js`, `timing.js`, `app.js`
4. `tests/sim.test.cjs` — run via `node --test` and iterate until 100% pass
5. Static hygiene, `node --check`, WCAG contrast check
6. `05-dev-notes.md`, `06-test-report.md`, `src/README.md`
