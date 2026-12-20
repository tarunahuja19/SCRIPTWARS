# GateCraft (Lite) — Digital Logic Simulator

An interactive fixed-grid (`40×24`) digital logic simulator built strictly in **Vanilla HTML5, CSS3, and ES6+ JavaScript** using pure retained-mode `<svg>` — zero build step, zero external libraries, zero CDNs, and full `file://` / static-hosting compatibility.

---

## Features
- **9 Component Types:** `AND`, `OR`, `XOR`, `NOR`, `NAND`, `NOT`, Toggle `INPUT`, `CLOCK` pulse generator (`halfPeriodTicks` 1–64), and `LED` Output.
- **Minimalist Dark Black ("Obsidian Carbon") UI:** Crisp dark-mode IDE layout (`SS-05` compliant) with detached rounded floating `#0A0A0C` panels on a pure `#000000` desk framing a matte `#050506` monochrome dot-matrix PCB canvas, tactile `242px` left `PARTS` drawer (wide `I/O & TIMING` strips + balanced `2×3` `LOGIC GATES` tile grid, recessed icon wells, right-aligned dimension pills, zero scrollbar at `1440×820`), aligned `46px` rail headers, borderless open inspector, segmented preset capsule switcher, physical insulated jumper wires with drop shadows and animated HIGH pulse dashes (respects `prefers-reduced-motion`), pill toggle switches, mini oscilloscope clocks, domed glass LEDs with halos, ANSI/IEEE Std 91/91a gate symbols, WCAG-verified signal encoding (`#4CE0FF` cyan HIGH / filled pins / `"1"` chips vs `#636973` neutral-gray LOW / hollow pins / `"0"` chips), `16px` invisible wire hit overlays, and `22px` (`r=11`) pin click targets.
- **Feedback-Safe Double-Buffered Tick Engine:** Play, Pause, Single-Step, adjustable tick speed (`1–20 Hz`), tick counter, and live `STABLE` / `PROP` / `OSC` status chip. Handles cross-coupled SR-Latches, 3×NOT Ring Oscillators, and single-gate self-loops with zero stack overflows.
- **One-Click Demo Presets:** `SR-Latch` (2×NOR), `Half Adder` (`XOR` + `AND`), and `Ring Osc` (3×NOT traveling wave).
- **Live Timing Diagram & Inspector:** Collapsible square-wave Timing Strip (up to 6 probes, 48-tick window) and right-hand Inspector with live Truth Table row highlighting and editable gate labels.
- **Undo/Redo & Persistence:** 50-step deep-cloned Undo/Redo stack (monotonic ID counters), automatic `localStorage` saving with graceful in-memory fallback banner, `Blob` JSON export, and strict schema-validated JSON import.

---

## Screenshots
![GateCraft (Lite) — Minimalist Dark Black ("Obsidian Carbon"): 2×NOR SR-Latch (R=0, S=0, Q=0, Q̄=1)](docs/screenshots/workbench-sr-latch.png)
*Default 2×NOR SR-Latch (`R=0, S=0, Q=0, Q̄=1`, tick `0003`) on the pure dark-black PCB perfboard with detached floating panels, large `PARTS` rail, physical insulated jumper wires, pill toggles, and domed glass LEDs.*

![GateCraft (Lite) — Minimalist Dark Black ("Obsidian Carbon"): 3×NOT Ring Oscillator with Live Timing Strip](docs/screenshots/workbench-ring-timing.png)
*3×NOT Ring Oscillator at tick `0008` (`OSC` status chip) with the collapsible 4-probe dual-color square-wave Timing Strip open.*

---

## Architecture & Module Map

```text
src/
├── index.html          # Semantic shell + classic <script defer> order
├── styles.css          # Minimalist Dark Black ("Obsidian Carbon") tokens, layout, SVG signal states
├── README.md           # Documentation, Q1/Q2 answers, schema & deploy guide
└── js/
    ├── constants.js    # 40×24 grid, GATE_DEFS, limits, storage key
    ├── symbols.js      # Pure ANSI/IEEE Std 91/91a SVG descriptors & truth tables
    ├── state.js        # Graph Maps/Sets, ID allocators, deleteGate, snapshots
    ├── sim.js          # Double-buffered stepSimulation + 1-hop toggleInputGate
    ├── storage.js      # Strict JSON validator, collision guard, localStorage, Blob export
    ├── presets.js      # SR-Latch, Half Adder, Ring Oscillator
    ├── renderer.js     # Pure SVG DOM renderer + feedback-aware wire router
    ├── timing.js       # Collapsible live square-wave Timing Diagram
    └── app.js          # Pointer Events, transport loop, Inspector, shortcuts
```

Every `.js` module uses a dual-environment UMD-lite IIFE (classic `<script defer>` in browsers — works directly on `file://` without ES module CORS issues — and `require()` in Node v22 tests).

---

## Double-Buffered Tick Simulation Loop (`js/sim.js`)

Rather than evaluating gates with naive recursive `getOutput()` calls (which immediately throw `RangeError: Maximum call stack size exceeded` on any feedback cycle), GateCraft evaluates the directed graph in two discrete phases inside `stepSimulation(state)`:

1. **Phase 1 — Read Previous Tick (`nextStates` & `nextClockTicks` Maps, zero mutations):**
   For every gate in `state.gates.values()`, read each input pin's wire via `state.inputPinToWire.get(pinId)` → `state.wires.get(wireId)?.value ?? 0`, compute the next bit with `evaluateGate(gate, inputs, nextClockTicks)`, and store the result in `nextStates`. `CLOCK` gates compute their next `tickCounter` in `nextClockTicks` without mutating `gate.tickCounter` early.
2. **Phase 2 — Commit Simultaneously:**
   Loop over `nextStates`, call `propagateFromGate(gateId, outputVal, state)` to update `gate.outputValue` and every outgoing wire in `state.outputPinToWires.get(gate.outputPinId)`, apply `nextClockTicks`, increment `state.tick`, and update `state.status` (`STABLE` if `changedCount === 0` or board empty, `OSC` if the output bitstring matches one of the last 16 recorded states in `state.recentStates`, else `PROP`).

**Documented deviation from starter snippet:** `state.wires` is keyed by `wireId` (paired with the `state.inputPinToWire` index) instead of `wires.get(pinId)` so individual wires can be deleted cleanly and fan-out/multi-drive constraints remain O(1). `evaluateGate(gate, inputs, nextClockTicks)` accepts the full `gate` object (not just `gate.type`) so `INPUT` and `CLOCK` gates evaluate purely from their own fields.

---

## README Questions (`05_README_QUESTIONS.MD`)

### Question 01 — Two-Tick SR-Latch Walkthrough & Why Double-Buffering Matters

In the `sr-latch` preset (`js/presets.js`):
- `SW1` (`R = 0`) drives `U1:in:0` (`NOR`, output `Q = 0` → `LED1`).
- `SW2` (`S = 0`) drives `U2:in:1` (`NOR`, output `Q̄ = 1` → `LED2`).
- Cross-coupled feedback: wire `W3` connects `U2:out` (`1`) → `U1:in:1`, and wire `W4` connects `U1:out` (`0`) → `U2:in:0`.

When the user clicks **`S` (`SW2`)** to set `S = 1`, `toggleInputGate(state, 'SW2')` updates only `SW2.outputValue = 1` and its direct outgoing wire `W2.value = 1` (1-hop, zero recursion). Before Tick 1 begins, wire values are: `W1(R)=0, W2(S)=1, W3(Q̄)=1, W4(Q)=0`.

- **Tick 1 — `stepSimulation(state)`:**
  - *Phase 1 (reads previous wires only):*
    - `U1` reads `[W1=0, W3=1]` → `evaluateGate(U1, [0, 1], nextClockTicks)` = `NOR(0,1)` = **`0`**. Stored in `nextStates.set('U1', 0)`.
    - `U2` reads `[W4=0, W2=1]` → `evaluateGate(U2, [0, 1], nextClockTicks)` = `NOR(0,1)` = **`0`**. Stored in `nextStates.set('U2', 0)`.
    - `LED1` reads `[W5=0]` → `0`; `LED2` reads `[W6=1]` → `1`.
  - *Phase 2 (commit):*
    - `propagateFromGate('U2', 0, state)` sets `U2.outputValue = 0`, `W3.value = 0`, `W6.value = 0`.
    - `U1` remains `0`, `W4.value = 0`. `state.tick` increments to `1`. Status = `'PROP'`.
- **Tick 2 — `stepSimulation(state)`:**
  - *Phase 1 (reads Tick 1's committed wires):*
    - `U1` reads `[W1=0, W3=0]` → `NOR(0,0)` = **`1`**. Stored in `nextStates.set('U1', 1)`.
    - `U2` reads `[W4=0, W2=1]` → `NOR(0,1)` = **`0`**. Stored in `nextStates.set('U2', 0)`.
    - `LED1` reads `[W5=0]` → `0`; `LED2` reads `[W6=0]` → **`0`**.
  - *Phase 2 (commit):*
    - `propagateFromGate('U1', 1, state)` sets `U1.outputValue = 1`, `W4.value = 1`, `W5.value = 1`.
    - `propagateFromGate('LED2', 0, state)` sets `LED2.outputValue = 0`. `state.tick` increments to `2`. Status = `'PROP'`.
  - *(Tick 3 flips `LED1` to `1`, and Tick 4 sees `changedCount === 0` → `'STABLE'` with `Q=1, Q̄=0`.)*

**What would break if wire values were updated directly in Phase 1 (without `nextStates`)?**
Evaluation would depend on `Map` insertion order:
- If `U2` ran before `U1`, `U2` would immediately overwrite `W3.value = 0`, causing `U1` in the *same* tick to see the new `W3=0` instead of the previous tick's `1` — creating asymmetric, order-dependent glitches.
- Worse, in the forbidden release (`S=0, R=0` from `Q=0, Q̄=0`), updating wires in place makes one NOR gate win the race arbitrarily based on which gate appears earlier in `state.gates`, hiding the true symmetric oscillation and producing non-physical one-tick teleportation across multi-stage chains (e.g., `Ring Osc` would collapse instead of propagating a wave one stage per tick).

---

### Question 02 — Deleting a Gate with 3 Wires & Post-Import ID Collision Prevention

#### 1. Everything cleaned up by `deleteGate(state, gateId)` (`js/state.js`)
Suppose gate `U3` has 1 incoming wire (`W1` from `SW1`) and 2 outgoing fan-out wires (`W2` → `LED1`, `W3` → `LED2`):
- **State cleanup (`js/state.js`):**
  1. Collects all connected wire IDs into a deduplicated `Set` (`attachedWireIds`) from `state.inputPinToWire` (incoming `W1`), `state.outputPinToWires.get(gate.outputPinId)` (outgoing `W2`, `W3`), plus a defensive sweep of `state.wires.values()` checking `fromGateId === gateId || toGateId === gateId`. Using a `Set` guarantees a self-loop wire is processed cleanly once.
  2. For each `wireId` in `attachedWireIds`:
     - Deletes `wire.toPinId` from `state.inputPinToWire` (clears `U3:in:0`, `LED1:in:0`, `LED2:in:0`).
     - Removes `wireId` from upstream `state.outputPinToWires.get(wire.fromPinId)` (removes `W1` from `SW1:out`'s `Set`, deleting the empty `Set` entry if `size === 0`).
     - Deletes `wireId` from `state.wires`.
  3. Defensively deletes all of `U3`'s own `inputPinIds` from `state.inputPinToWire` and `U3.outputPinId` from `state.outputPinToWires`.
  4. Deletes `U3` from `state.gates`.
  5. Clears `state.selectedGateId` if it was `U3`, clears `state.pendingWireFrom` if it originated from `U3`, filters `U3` out of `state.probes`, and calls `resetRecentStates(state)`.
- **History, persistence & UI cleanup (`js/app.js` + `js/renderer.js`):**
  1. `removeGateWithToast` pushes a deep-cloned Undo snapshot *before* deletion (never decrementing `nextGateSeq`/`nextWireSeq`).
  2. `persistImmediate()` writes the clean graph to `localStorage`.
  3. `renderer.render(state)` detects stale IDs in `wireNodes` (`W1`, `W2`, `W3`) and `gateNodes` (`U3`), removes their `<g data-wire-id>` and `<g data-gate-id>` SVG nodes from `layers.wires` and `layers.gates`, and deletes their entries from `wireNodes` and `gateNodes`.
  4. `renderInspector()`, `timing.render(state)`, and `showToast("Deleted U3 and 3 wires.", true)` update the UI cleanly.

#### 2. Stopping ID clashes after importing a saved JSON file
Two independent layers guarantee zero collisions inside `js/storage.js` and `js/state.js`:
1. **High-water mark scan on import (`validateCircuitJSON` in `js/storage.js`):**
   Every imported gate ID, pin ID, and wire ID is scanned with `extractTrailingNumber(id)` (`match = /(\d+)$/`) guarded by `Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER`. Even if a file's `meta.nextGateSeq` was tampered down to `1`, the importer sets:
   - `meta.nextGateSeq = Math.max(metaNextGateSeq, maxGateSuffix + 1)`
   - `meta.nextWireSeq = Math.max(metaNextWireSeq, maxWireSuffix + 1)`
   (For example, importing `U99` and `W42` with tampered `meta: { nextGateSeq: 1, nextWireSeq: 1 }` yields `nextGateSeq = 100` and `nextWireSeq = 43`.) Preset loads and JSON imports also preserve `Math.max(oldSeq, importedSeq)` so Undo remains strictly monotonic.
2. **Collision-checking allocation loops (`allocateGateId` / `allocateWireId` in `js/state.js`):**
   When placing a new gate or wire, the allocator scans existing IDs and pins (`usedPins = collectUsedPinIds(state)` and `usedIds = collectUsedNodeIds(state)` for gates; `usedPins`, `state.wires`, and `state.gates` for wires) and loops `while (true)` incrementing the counter (wrapping safely to `1` only at `Number.MAX_SAFE_INTEGER`):
   - `allocateGateId` ensures the candidate gate ID (`${def.prefix}${seq}`) **and** all of its deterministic pin IDs (`${id}:in:${i}` and `${id}:out`) are non-reserved and absent from `state.gates`, `usedIds`, and `usedPins`. Even a custom imported gate whose `outputPinId` happens to be `"U1:out"` cannot collide — `allocateGateId` skips `U1` and issues `U2`.
   - `allocateWireId` ensures the candidate wire ID (`W${seq}`) is non-reserved and absent from `state.wires`, `state.gates`, and `usedPins`.

---

## JSON Circuit Schema (`schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "meta": {
    "nextGateSeq": 7,
    "nextWireSeq": 7,
    "tick": 0
  },
  "gates": [
    {
      "id": "SW1",
      "type": "INPUT",
      "label": "R",
      "gx": 6,
      "gy": 6,
      "inputPinIds": [],
      "outputPinId": "SW1:out",
      "state": 0,
      "outputValue": 0
    }
  ],
  "wires": [
    {
      "id": "W1",
      "fromGateId": "SW1",
      "fromPinId": "SW1:out",
      "toGateId": "U1",
      "toPinId": "U1:in:0",
      "value": 0
    }
  ]
}
```

### Validation Rules (`validateCircuitJSON`)
- Root must be a plain JSON object with `schemaVersion === 1`, array `gates`, array `wires`, and no reserved own keys (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty`).
- Optional `meta.nextGateSeq`, `meta.nextWireSeq`, and `meta.tick` must be non-negative JS safe integers (`Number.isSafeInteger(val) && val >= 0`), so importing `U999999999`, `W999999999`, or `meta.tick = 999999999` followed by edits/steps always produces a valid, reloadable autosave.
- Gate `id`, wire `id`, and pin IDs must be non-empty trimmed strings (`1..80` chars) with no ASCII control characters (`\x00–\x1F`, `\x7F`), not in `RESERVED_IDS` (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, `hasOwnProperty`), and globally unique (zero duplicate gate/wire/pin collisions).
- Gate `type` must be one of `AND`, `OR`, `XOR`, `NOR`, `NAND`, `NOT`, `INPUT`, `CLOCK`, `LED`.
- Grid coordinates `gx`, `gy` must be integers strictly within `[0..40 - def.w]` × `[0..24 - def.h]` (out-of-bounds files are **rejected**, never silently clamped).
- `label` (optional) must be a non-empty (non-whitespace) string up to `120` chars (always rendered via `textContent`; renderer also falls back defensively to `gate.id`).
- `INPUT.state` (if provided alongside `outputValue`) must match `outputValue`.
- `CLOCK.halfPeriodTicks` must be an integer in `[1..64]`; `CLOCK.tickCounter` must be an integer in `[0..halfPeriodTicks - 1]` (out-of-range values are rejected, not wrapped).
- Every wire must reference existing `fromGateId` and `toGateId`, match `fromGate.outputPinId` → an entry of `toGate.inputPinIds` (direction check), and never double-drive the same input pin.

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Play / Pause continuous tick loop (ignored on buttons/links/inputs) |
| `S` or `.` | Advance one double-buffered tick (ignored with `Ctrl`/`Cmd`/`Alt`) |
| `Delete` / `Backspace` | Delete focused wire, focused gate, or selected gate (and attached wires) |
| `Esc` | Revert label input if editing; otherwise cancel placement / pending wire / clear selection |
| `Ctrl+Z` / `Cmd+Z` | Undo last edit |
| `Ctrl+Y` / `Cmd+Shift+Z` | Redo |
| `Arrow keys` | Nudge selected gate by 1 grid cell |

---

## Local Verification & Testing

Run the Node v22 automated test suite (25 tests covering truth tables, SR-Latch, Ring Oscillator, self-loops, `CLOCK`, fan-out/multi-drive, cascading deletion, Undo/Redo seq monotonicity, strict JSON validation, ID collisions, `U999999999`/`W999999999`/`meta.tick=999999999` & `Number.MAX_SAFE_INTEGER` round-trip, `localStorage` error fallbacks, wire routing incl. `gx=0`/`36..37` edge detours outside gate plates & sharp-tee fan-out junction dots, `.out-active` output leads, wire `Delete`/`Backspace`, renderer gate-cache rebuilds, dual-color full-slot timing segments & 55-tick rolling window, static hygiene, dead-symbol cleanup, WCAG contrast, and an end-to-end `app.js` controller `vm` integration test). From `src/` inside the repository:

```bash
node --test ../tests/sim.test.cjs
```

Serve `src/` locally with Node (no install needed):

```bash
node -e "const h=require('http'),f=require('fs'),p=require('path');const d='.';const m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};h.createServer((q,s)=>{const u=q.url==='/'?'/index.html':q.url.split('?')[0];const fp=p.resolve(d,'.'+u);if(!fp.startsWith(p.resolve(d)))return s.writeHead(403).end();f.readFile(fp,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream'}).end(b))}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'))"
```

Or open `src/index.html` directly via `file://`.

---

## Deploying as a Static Site
This `src/` folder is a ready-to-deploy static bundle (zero build command needed):

- **GitHub Pages:** Copy the contents of `src/` to the root of a repository (or `docs/`), push to GitHub, then enable **Settings → Pages → Deploy from a branch (`main` / `/` or `/docs`)**.
- **Netlify:** Drag and drop the `src/` folder into Netlify Drop, or connect the repo with **Base directory:** `challenges/gatecraft-lite/src`, **Build command:** *(empty)*, **Publish directory:** `.`
- **Vercel:** Import the repository with **Root Directory:** `challenges/gatecraft-lite/src`, **Framework Preset:** `Other`, **Build Command:** *(empty)*, **Output Directory:** `.`
