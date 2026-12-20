# Extracted Brief — TASK_02: PIXEL_REPLAY.JS

## SS-01 — `TASK_02 — PIXEL_REPLAY.JS`
- Difficulty: `EASY` | Points: `100 POINTS` | Tags: `HTML`, `CSS`, `JAVASCRIPT`, `DOM GRID`, `STATE HISTORY`
- Headline: `PIXELREPLAY — 16×16 PIXEL ART STUDIO WITH TIME-LAPSE REPLAY`
- Summary: "Build a DOM-grid pixel art studio in Vanilla JavaScript featuring click-and-drag painting, a proper branching Undo/Redo stack, and an animated Time-Lapse Replay that redraws your artwork stroke by stroke."

## SS-02 — `01_GOALS.TXT`
- Master event delegation on a dynamic 16×16 CSS Grid without attaching hundreds of individual event listeners.
- Implement a clean Undo / Redo history stack that clears the redo branch whenever a new edit is made.
- Practice pointer state tracking (`pointerdown`, `pointermove`, `pointerup`) for smooth click-and-drag painting.
- Animate recorded action logs sequentially using timers or `requestAnimationFrame`.

## SS-03 — `02_REQUIREMENTS.TXT`
- Browser-based 16×16 pixel art editor using pure DOM elements (no HTML5 Canvas required).
- **16×16 Interactive Grid:** Single-click and click-and-drag painting with selectable color palette, custom color picker, and Eraser tool.
- **Undo & Redo Stack:** Undo/Redo controls (`Ctrl+Z` / `Ctrl+Y`) grouping a continuous drag stroke or individual edits cleanly and clearing redo history when a new edit occurs after undoing.
- **Time-Lapse Replay Mode:** Clear board and replay every recorded paint action in chronological order with configurable speed (`1×`, `2×`, `4×`) while disabling user edits during playback.
- **Clear Board & Persistence:** Auto-save current canvas state and action history to `localStorage` so refreshing preserves the artwork.

## SS-04 — `03_TECHNICAL_DETAILS.MD`
- Pure Vanilla HTML, CSS, and JavaScript. Attach pointer listeners to the parent grid container using event delegation rather than 256 separate listeners.
- Starter Undo/Redo pattern: `undoStack.push(action); redoStack = [];` on `recordAction(action)`; `undo()` pops `undoStack` onto `redoStack`.
- No external drawing libraries or UI frameworks. Keep pointer state clean even if the user releases the mouse button outside the grid.

## SS-05 — `04_TECH_STACK.TXT`
- HTML5: Semantic toolbar controls, color inputs, data-attributed 16×16 grid container.
- CSS3: CSS Grid (`grid-template-columns: repeat(16, 1fr)`), `user-select: none`, crisp active tool highlights.
- JavaScript (ES6+): Event delegation, Pointer Events, Array stacks, `setTimeout` / `requestAnimationFrame`, and `localStorage`.

## SS-06 — `05_README_QUESTIONS.MD`
- Include screenshots or short screen recording in `README.md`, and answer referencing actual functions & code:
  - **QUESTION 01:** "When I drag across 5 cells in one go, what exact data are you pushing to undoStack? And if my mouse moves over the same cell twice during that drag, how do you make sure you don't overwrite its original color?"
  - **QUESTION 02:** "For the replay feature, are you reading from undoStack or a separate log? Show me what happens in your code if I change the speed or hit Clear Board while a replay is running."

## SS-07 — `USER_STORIES.CHK` (`0/11 DONE`)
1. Render a 16×16 interactive pixel grid using CSS Grid and Vanilla JS event delegation.
2. Support both click and click-and-drag painting smoothly, stopping cleanly if the pointer is released outside the grid.
3. Provide a color palette, custom `<input type="color">` picker, and an Eraser tool.
4. Implement working Undo and Redo buttons (plus `Ctrl+Z` / `Ctrl+Y` shortcuts).
5. Clear the Redo stack automatically whenever the user paints a new pixel after undoing.
6. Record every paint action in order and implement a "Replay" button that animates the artwork from a blank grid.
7. Support at least 2 replay speeds (`1×` and `2×` or `4×`) and prevent editing while replay is active.
8. Persist the current artwork in `localStorage` across page reloads and include a "Clear Board" button.
9. (Optional) Add a Paint Bucket (Flood Fill) tool or Export to PNG button.
10. Validate the HTML, CSS, and JS code with zero console errors.
11. Document your Undo/Redo and Replay data structure, include screenshots or a short screen recording in the README, and deploy the live site.
