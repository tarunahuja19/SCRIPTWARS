# Phase 1 — Initial Orchestration Plan (`gatecraft-lite`)

## 1. Objective & Scoring Breakdown (`SS-01`..`SS-08`)
Build **GateCraft (Lite)**, a browser-based fixed-grid digital logic simulator in **strictly Vanilla HTML5, CSS3, and ES6+ JavaScript** (zero external JS/CSS/font/graph libraries) worth **400 points**:
- **Checkpoint 1 — 150 PTS:** Workspace & Wiring (`SS-01`, `SS-03`, `SS-07` items 1–4)
- **Checkpoint 2 — 150 PTS:** Feedback-Safe Tick Engine (`SS-01`, `SS-03`, `SS-04`, `SS-07` items 5–7)
- **Checkpoint 3 — 100 PTS:** Save, Load & Preset (`SS-01`, `SS-03`, `SS-07` items 8–9)
- **Polish & Bonus:** Clock Pulse component, Undo/Redo, live square-wave Timing Diagram (`SS-07` item 10)
- **Quality & Deliverables:** Zero console errors across wiring/deletion/JSON import-export (`SS-08` item 11); README documenting tick loop, JSON schema, Q1/Q2 answers referencing actual code, screenshots/recording, and deploy-ready static bundle (`SS-06`, `SS-08` item 12).

## 2. Hard Constraints
- Zero Fabric.js, Konva, React Flow, D3, or any external graph/UI libraries (`SS-02`, `SS-04`).
- No naive recursive `getOutput()` evaluation — must use double-buffered tick evaluation (`SS-04`).
- Clean cascading deletion of all attached wires when deleting a gate (`SS-04`, `SS-06`, `SS-07` item 7).
- Offline-clean, crisp dark-mode IDE layout with anti-AI-slop design grounded in Awwwards references and `ui-ux-pro-max` guidance (`SS-05`, user prompt).
- Works identically on `file://`, `http://localhost`, and Node v22 unit tests.

## 3. Screenshot Routing Plan
See [screenshot-manifest.md](file:///c:/Users/TARUN/OneDrive/Desktop/SCRIPTWARS/challenges/gatecraft-lite/inputs/screenshot-manifest.md).

## 4. Research Questions for `research-agent`
1. Identify Awwwards-recognized interactive canvas, modular synth, and hardware-inspired dark web tools for anti-AI-slop visual inspiration.
2. Consult `ui-ux-pro-max` local CSV databases for dark precision instrument palettes, typography, radii, and accessibility guidelines.
3. Compare pure `<svg>` vs HTML5 `<canvas>` for ≤1,000-node interactive schematic editors.
4. Verify Pointer Events + `getScreenCTM().inverse()` + `DOMPoint` best practices.
5. Reference ANSI/IEEE Std 91/91a gate symbol conventions and NOR SR-Latch double-buffered physics.
6. Verify WCAG 1.4.1 / 1.4.11 contrast rules and colorblind-safe Okabe-Ito signal encoding.
7. Research SVG thin-wire hit-overlay patterns, `localStorage` quota/security fallbacks, `Blob` export/revoke patterns, and `file://` traps (`crypto.randomUUID`, ES modules).
8. Review open-source logic simulator UX conventions (Logisim-evolution, CircuitVerse, Digital, Digisim).

## 5. Ideation Axes for `ideation-agent`
- Axis A: Visual identity — tactile hardware bench vs blueprint drafting vs retro phosphor CRT.
- Axis B: Core simulation ergonomics — immediate manual toggle feel without breaking double-buffering, status chip feedback (`STABLE`/`PROP`/`OSC`).
- Axis C: Bonus differentiators — Clock component, Undo/Redo, live square-wave Timing Diagram, interactive Truth Table Inspector.
- Axis D: Hardening — strict JSON validation, ID collision safety, self-loop cleanup, XSS-safe DOM rendering.

## 6. Early Risks & Test / Guard Focus
- **Feedback bugs:** Naive recursion, premature in-place wire writes breaking SR-Latch symmetry, empty-board false `OSC`.
- **Dangling graph refs:** Self-loops or shared fan-out wires left in `outputPinToWires` or `inputPinToWire` after `deleteGate`.
- **ID clashes after JSON import:** Resetting or trusting tampered `meta` sequence counters.
- **XSS / security:** Rendering imported gate `label` via `innerHTML` or accepting `__proto__` IDs.
- **Usability:** Tiny wire hit areas, drag stealing click on Toggle Input, backward feedback wires crossing gate bodies.
