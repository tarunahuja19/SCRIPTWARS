# Phase 3 — Ideation & Concept Selection (`IDEA-01`..`IDEA-17`)

## 1. End-to-End Concepts Evaluated

| Concept | Aesthetic & Architecture | Rubric Fit | Anti-Slop Score | Complexity | Verdict |
|---|---|---|---|---|---|
| **Concept A — Bare Blueprint** | Minimal cyan-on-navy drafting sheet, toolbar only, no inspector/timing | Good | 4.10/5 | S | Runner-up |
| **Concept B — Midnight Bench (Winner)** | Matte OLED-dark precision hardware bench (`#0E1012`/`#14171B`/`#1B1F25`), `2px` radii, ANSI/IEEE Std 91/91a symbols, `40×24` SVG grid, collapsible left parts rail + right Inspector/Truth Table + collapsible bottom Timing strip, double-buffered engine, full JSON hardening | Outstanding (hits all 400 pts + bonus items) | **4.90/5** | M | **Selected Winner** |
| **Concept C — Phosphor Lab** | Heavy CRT scanlines, glow shaders, skeuomorphic cables | Risky readability | 3.75/5 | L | Rejected (fails crisp dark-mode IDE clarity & reduced-motion minimalism) |

## 2. Idea Pool (`IDEA-01`..`IDEA-17`)

| ID | Idea | Inspired By | Rubric Target | Size | Risk | Status |
|---|---|---|---|---|---|---|
| `IDEA-01` | Matte OLED-dark hardware instrument aesthetic (`2px` radii, `1px` rules, ref-designators, zero purple/glass/emoji) | `RES-01`, `RES-02` | Visual Polish / `SS-05` | S | Low | Selected (Core) |
| `IDEA-02` | Pure retained-mode `<svg>` `40×24` fixed grid (`960×576`) with coordinate rulers | `RES-03`, `RES-11` | CP1 / `SS-02` | M | Low | Selected (Core) |
| `IDEA-03` | ANSI/IEEE Std 91/91a distinct SVG gate symbols (`AND`, `OR`, `XOR`, `NOR`, `NAND`, `NOT`) + hardware `INPUT`/`CLOCK`/`LED` | `RES-05`, `RES-01` | CP1 / `SS-03` | S | Low | Selected (Core) |
| `IDEA-04` | Pointer Events with `getScreenCTM().inverse()` + `DOMPoint`, `setPointerCapture`, drag/click `4px` threshold | `RES-04` | CP1 / `SS-05` | M | Low | Selected (Core) |
| `IDEA-05` | Okabe-Ito-safe high-contrast HIGH `#2DD4FF` vs LOW `#5C6B7F` + redundant stroke width, pin fill, `"1"`/`"0"` chips | `RES-07`, `RES-12` | CP1 / `SS-03` | S | Low | Selected (Core) |
| `IDEA-06` | `16px` invisible SVG wire hit overlay (`pointer-events="stroke"`) + `r="11"` pin click target | `RES-08`, `RES-12` | CP1 / `SS-07` | S | Low | Selected (Core) |
| `IDEA-07` | Feedback-aware orthogonal PCB wire routing (backward feedback wires loop cleanly outside gate bodies) | `RES-11`, `RES-06` | CP1 & CP2 | M | Med | Selected (Core) |
| `IDEA-08` | Strictly double-buffered `stepSimulation(state)` with `nextStates` + `nextClockTicks` Maps, plus `STABLE`/`PROP`/`OSC` chip | `RES-06` | CP2 / `SS-04` | M | Low | Selected (Core) |
| `IDEA-09` | Synchronous 1-hop `toggleInputGate` (direct outgoing wires only, zero recursion) | `RES-06`, `RES-11` | CP1 & CP2 | S | Low | Selected (Core) |
| `IDEA-10` | `CLOCK` pulse generator component with configurable `halfPeriodTicks` (`1..64`) | `RES-11`, `SS-07#10` | Bonus / CP2 | S | Low | Selected (Bonus) |
| `IDEA-11` | Deep-cloned Undo/Redo stack (max 50) preserving monotonic `nextGateSeq`/`nextWireSeq` | `RES-12`, `SS-07#10` | Bonus / UX | S | Low | Selected (Bonus) |
| `IDEA-12` | Collapsible live square-wave SVG Timing Diagram strip (`116px`) | `RES-01`, `SS-07#10` | Bonus / CP2 | M | Low | Selected (Bonus) |
| `IDEA-13` | Collapsible right Inspector panel with editable label, live state, truth table highlighting active row, timing probe toggle | `RES-11`, `RES-02` | Polish / UX | M | Low | Selected (Core) |
| `IDEA-14` | Strict JSON schema validator, reserved ID rejection, `usedPinIds` & sequence-counter collision guard, `Blob` export, `localStorage` fallback banner | `RES-09`, `RES-10` | CP3 / `SS-06` | M | Low | Selected (Core) |
| `IDEA-15` | Three pre-settled one-click presets: `SR-Latch (2×NOR)`, `Half Adder`, `Ring Oscillator (3×NOT)` | `RES-06`, `RES-11` | CP3 / CP2 | S | Low | Selected (Core) |
| `IDEA-16` | IEC rectangular symbol standard toggle + marquee box-select / copy-paste | `RES-05`, `RES-11` | Optional extra | L | Med | Deferred (out of scope for Lite sprint) |
| `IDEA-17` | Full keyboard shortcuts & ARIA accessibility (`Space`, `S`, `Del`, `Esc`, `Ctrl+Z/Y`, arrow nudge, focus rings, `aria-live`, `role="alert"`) + screen-reader circuit netlist drawer | `RES-12` | A11y / UX | S–M | Low | Partially Selected (keyboard/focus/ARIA selected; netlist drawer deferred) |
