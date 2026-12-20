# 01 — Initial Plan (Phase 1)

- **Objective:** Build **CadenceLock (Lite)** (`TASK_01`, 100 pts) inside `challenges/cadence-lock/` using pure Vanilla HTML/CSS/ES6+, zero external dependencies, and a fresh Swiss Chronograph / Horology Vault visual identity distinct from all 4 prior builds.
- **Screenshot Routing:** Matches `inputs/screenshot-manifest.md` (`SS-01..SS-08`).
- **Research Queries Executed:**
  1. Awwwards horology, watch, chronograph, and minimal security sites (*The Watch*, *Atom Watch*, *The Horological Smartwatch*, *Prime Security*, *Safe Security*).
  2. MDN `KeyboardEvent`, `event.repeat`, `paste`, `drop`, `beforeinput`, `compositionstart`, `performance.now()`.
- **Non-Negotiables:** `<main>`, `<section>`, `<form>`, `<output>` semantic tags; `performance.now()` only for inter-key deltas; zero frameworks/biometric/math libs; paste/drop blocked on both enrollment & verification; `event.repeat` & modifier keys ignored; Backspace/selection/clear keeps timestamps strictly synced with text length; both optional #9 and #10 bonuses implemented.
