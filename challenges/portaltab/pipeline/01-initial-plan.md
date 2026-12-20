# 01 — Initial Plan (P1)

**Challenge:** `TASK_03 — PORTAL_TAB.JS`  
**Workspace Target:** `challenges/portaltab/` (do NOT modify `gatecraft-lite/` or `logstream-50k/`; stay on current git branch).

## Scope & Decomposition
1. **Requirements Capture (`inputs/`)**: Persist verbatim transcription of `SS-01..SS-08` and extracted brief.
2. **Research (`02-research.md`)**: Ground visual language in verified Awwwards minimalism/Swiss references + `ui-ux-pro-max` CSV entries; research cross-window geometry quirks (Windows DWM side borders, Firefox `mozInnerScreenX/Y` & RFP, docked DevTools, multi-monitor negative coordinates, `BroadcastChannel` lifecycle & background-tab timer throttling, fixed-timestep anti-tunneling).
3. **Ideation (`03-ideation.md`)**: Evaluate 3 distinct visual/spatial concepts ensuring high chromatic distance (ΔE76) from the two dark sibling challenges; select winning light drafting-instrument concept.
4. **Master Plan (`04-master-plan.md`)**: Lock module boundaries, wire protocol, physics state machine, WCAG-verified CSS token sheet, file tree, and test plan.
5. **Implementation (`src/`)**: Pure Vanilla HTML/CSS/JS dual-env classic `<script defer>` modules (`constants.js`, `geometry.js`, `protocol.js`, `physics.js`, `renderer.js`, `app.js`).
6. **Verification (`tests/`, `06-test-report.md`)**:
   - `node --check` on every `.js`/`.cjs` file.
   - `node --test challenges/portaltab/tests/portaltab.test.cjs` covering geometry, 4-edge portal detection, physics substeps, distributed FSM, dedup, rollback, heartbeat timeout, static hygiene, and WCAG 2.1 contrast across all rendered CSS pairs.
   - Live headless Chrome CDP verification using two simultaneous real tabs over genuine `BroadcastChannel('portaltab-sync')` + screenshot capture (`solo-bench.png`, `dual-window-portal.png`, `calibration-inspector.png`).
7. **Documentation (`src/README.md`, `05-dev-notes.md`)**: Exact-code answers to Q01 and Q02, side-by-side window setup instructions, deployment guide (no fabricated live URL), embedded screenshots.

## Risk Areas Identified Upfront
- **Coordinate misalignment**: Windows/Chrome report `outerHeight - innerHeight` combining titlebar, tab strip, bookmarks bar, and bottom frame border; side-docked DevTools inflate `outerWidth - innerWidth`.
- **Duplicate balls / ping-pong**: Single-frame double-send, simultaneous startup in 2 tabs spawning 2 balls, or crossing a `gap > 0` seam and bouncing immediately back into sender.
- **Orphaned balls on crash/disconnect**: In-flight handoff whose target window closes before receiving it needs deterministic ACK-timeout rollback reflection.
- **Background throttling**: `requestAnimationFrame` pauses in unfocused tabs; heartbeats MUST run on `setInterval`, never `rAF`.
- **AI-slop risk**: Avoid dark neon glow cards, glassmorphic soup, purple/cyan gradients, emoji icons, and oversized marketing chrome; keep `>= 92%` of the viewport pure instrument canvas.
