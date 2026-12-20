# Extracted Challenge Brief — Verbatim (`SS-01`..`SS-08`)

## SS-01 (`media_1797762103993_38a314c6.png` — `TASK_05 — GATECRAFT.JS`)
- **Badge:** `DIFFICULT`
- **Tags:** `HTML`, `CSS`, `JAVASCRIPT`, `SVG / CANVAS`, `SIMULATION`
- **Points:** `400 POINTS (CHECKPOINT 1: 150 PTS • CHECKPOINT 2: 150 PTS • CHECKPOINT 3: 100 PTS)`
- **Headline:** `GATECRAFT (LITE) — DIGITAL LOGIC SIMULATOR`
- **Summary:** "Architect an interactive fixed-grid digital logic simulator in Vanilla JavaScript where users place and wire logic gates, simulate feedback circuits like an SR-Latch without stack overflows, and save/load their circuits as JSON."
- **Checkpoints:**
  - `Checkpoint 1: 150 PTS — Workspace & Wiring`
  - `Checkpoint 2: 150 PTS — Feedback-Safe Tick Engine`
  - `Checkpoint 3: 100 PTS — Save, Load & Preset`

## SS-02 (`media_1797762121795_bb4b0372.png` — `01_GOALS.TXT`)
- Build an interactive 2D node-and-wire workspace using pure DOM/SVG or HTML5 Canvas (no graph libraries).
- Design a double-buffered tick-based simulation loop that handles stateful feedback circuits (like an SR-Latch) without infinite recursion.
- Manage directed graph state (nodes, input/output pins, and wires) cleanly in Vanilla JavaScript.
- Implement full circuit serialization and deserialization using JSON and localStorage.

## SS-03 (`media_1797762139409_2c766696.png` — `02_REQUIREMENTS.TXT`)
- **Intro:** "You should create a browser-based digital circuit workbench on a fixed-size grid canvas/board using Vanilla JavaScript. The application should have the following features:"
- **CP1 (150 PTS) – WORKSPACE & WIRING:** "Place, drag, wire (click output pin → click input pin), and delete AND, OR, NOT, XOR, Toggle Input, and LED Output components on a fixed grid, visually distinguishing HIGH (1) and LOW (0) states on wires, pins, and LEDs."
- **CP2 (150 PTS) – FEEDBACK-SAFE TICK ENGINE:** "Execute a discrete tick-based simulation loop (with Play, Pause, Single-Step, and Tick Speed controls) so stateful feedback loops—such as a 2-gate SR-Latch or Clocked Oscillator—simulate reliably without triggering Maximum call stack size exceeded."
- **CP3 (100 PTS) – SAVE, LOAD & PRESET:** "Export and re-import circuits as JSON files, auto-save the current board to localStorage, and include at least 1 working preset button (e.g., \"Load Half Adder\" or \"Load SR-Latch\")."

## SS-04 (`media_1797762161099_4b510f1a.png` — `03_TECHNICAL_DETAILS.MD`)
- "For this project, you must build the rendering, wiring, and simulation engine strictly in Vanilla HTML, CSS, and JavaScript—no Fabric.js, Konva, React Flow, or graph libraries."
- "Do NOT evaluate gates using naive recursive getOutput() calls, as any feedback loop will immediately trigger Maximum call stack size exceeded."
- "Instead, use a double-buffered tick evaluation loop where every gate reads from the previous tick's wire states and writes to the next tick's state:"
  ```js
  function stepSimulation(gates, wires) {
    const nextStates = new Map();
    for (const gate of gates) {
      const inputs = gate.inputPinIds.map((pinId) => wires.get(pinId)?.value ?? 0);
      nextStates.set(gate.id, evaluateGate(gate.type, inputs));
    }
    for (const [gateId, outputVal] of nextStates) {
      propagateFromGate(gateId, outputVal, wires);
    }
  }
  ```
- **Callout:** "Ensure deleting a gate also cleanly removes all connected wires so no dangling references remain in the simulation graph."

## SS-05 (`media_1797762176640_8ae16645.png` — `04_TECH_STACK.TXT`)
- **HTML5:** "Fixed-grid workspace using `<svg>` + DOM nodes or HTML5 `<canvas>`, with toolbar and simulation controls."
- **CSS3:** "Crisp dark-mode IDE layout with clear visual state indicators for HIGH (1) vs. LOW (0) signals."
- **JavaScript (ES6+):** "Double-buffered tick simulation, Pointer Events, graph state management, and JSON / localStorage persistence."

## SS-06 (`media_1797762191811_07e95ab0.png` — `05_README_QUESTIONS.MD`)
- **Callout:** "Include screenshots or a short screen recording of what you built in your repository's `README.md`, and answer the questions below (referencing your actual functions and code):"
- **QUESTION 01:** "Open your stepSimulation function and walk me through two ticks of an SR-Latch using your actual variables. What would break in your code if you updated the wire values directly instead of using a second buffer?"
- **QUESTION 02:** "When I delete a gate that has 3 wires attached, show me everything you clean up in your state and on the screen. Also, after I import a saved JSON file and place a new gate, how do you stop its ID from clashing with the imported ones?"

## SS-07 (`media_1797762216450_b7001015.png` — `USER_STORIES.CHK`, badge `0/12 DONE`, items 1–10)
1. Render a clean fixed-grid circuit workspace using pure DOM/SVG or HTML5 Canvas (no external libraries).
2. Support placing, dragging, and deleting AND, OR, NOT, XOR, Toggle Input, and LED Output components.
3. Allow users to connect an output pin to an input pin with a visible wire and delete individual wires on click.
4. Visually distinguish HIGH (1) and LOW (0) signal states on wires, pins, and LEDs in real time.
5. Execute a double-buffered tick simulation loop with Play, Pause, Single-Step, and adjustable tick speed.
6. Successfully build and simulate a feedback circuit (e.g., an SR-Latch) without stack overflow or freezing.
7. Cleanly delete all attached wires whenever a gate is removed from the board.
8. Include at least 1 one-click demo preset (e.g., Half Adder or SR-Latch) for instant verification.
9. Export and import circuits as JSON files, plus auto-save the current workspace to localStorage.
10. (Optional) Add a Clock Pulse component, Undo/Redo, or a live square-wave Timing Diagram.

## SS-08 (`media_1797762228626_416e8098.png` — scrolled bottom of `USER_STORIES.CHK`, items 7–12)
- Repeats items 7–10 above, plus final items 11–12:
11. "Validate zero console errors across wiring, deletion, and JSON import/export."
12. "Document your tick-based simulation loop and JSON schema, include screenshots or a short screen recording in the README, and deploy the live site."
    - *(Environment note: live external deployment requires user hosting/auth; prepare static deploy-ready files + hosting instructions without fabricating a live URL.)*
