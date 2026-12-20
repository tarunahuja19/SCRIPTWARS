# Extracted Brief — TASK_03: PORTAL_TAB.JS

**Challenge:** `PORTALTAB (2-WINDOW EDITION) — CROSS-WINDOW PHYSICS HANDOFF`  
**Difficulty:** `MODERATE` | **Score:** `200 PTS` (`CP1: 100 PTS` + `CP2: 100 PTS`)  
**Stack:** Pure Vanilla `HTML`, `CSS`, `JavaScript` (ES6+), HTML5 `<canvas>`, `BroadcastChannel('portaltab-sync')`, `requestAnimationFrame`, Window Geometry APIs, `crypto.randomUUID()`.  
**Exclusions:** No physics engines (Matter.js, Box2D), no frontend frameworks, no build step, no external CDNs or fonts.

## Core Goals (`SS-02`)
1. Master cross-tab communication via `BroadcastChannel`.
2. Understand viewport vs. desktop coordinate mapping (`window.screenX`, `window.screenY`, `innerWidth`, `innerHeight`, chrome offsets).
3. Implement frame-rate-independent motion with `requestAnimationFrame` and clamped delta time.
4. Implement distributed peer cleanup with tab heartbeats when a window closes unexpectedly.

## Checkpoints (`SS-01`, `SS-03`)
- **CP1 (100 PTS) — Physics & Peer Discovery**
  - Ball on full-viewport HTML5 `<canvas>` bouncing cleanly off walls.
  - Click-and-flick launching (plus pull-back sling and keyboard launch).
  - Auto-discover peer window(s) via `BroadcastChannel('portaltab-sync')` with compact HUD showing Window ID and connection status.
- **CP2 (100 PTS) — Horizontal Portal Handoff & Heartbeat**
  - Side-by-side (left/right) shared edge transfers ball preserving vertical desktop position, velocity, and angle.
  - Active portal edges visually glow along the connected span.
  - Closing or crashing a peer window triggers heartbeat timeout (`< 2000ms`, target `1750ms`) reverting the edge to a solid wall.

## Optional Bonus Scope (`SS-07` #9)
- Vertical (top/bottom) portal handoff **and** 3+ connected windows (mesh topology with deterministic tie-breaking per edge).

## Technical Constraints (`SS-04`, `SS-05`)
- Channel name: `'portaltab-sync'`.
- Starter `getWindowBounds(id)` extended safely for multi-monitor negative coordinates, side border symmetry, Gecko `mozInnerScreenX/Y`, RFP zero-geometry detection, and side-docked DevTools anomaly warnings.
- Full-viewport `100vw × 100vh` (`100dvh`) zero-overflow CSS3 layout with subtle edge glow indicators.
- `crypto.randomUUID()` primary ID generator (with `crypto.getRandomValues` fallback for non-secure LAN HTTP contexts).

## User Story Matrix (`SS-07`, `SS-08` — 11/11 Target)
1. Open same URL in 2 browser windows & auto-discover peer via `BroadcastChannel`.
2. Smooth delta-time animated ball via `requestAnimationFrame`.
3. Click-and-flick (and pull-back slingshot) launch with custom direction & speed.
4. Viewport-to-desktop coordinate mapping accounting for window chrome offsets.
5. Horizontal Left/Right transfer preserving velocity & vertical alignment.
6. Visual highlight/glow strictly along active portal edge span.
7. Heartbeat timeout reverting disconnected edge to solid wall within 2s (`1750ms`).
8. "Reset / Spawn Ball" button (cross-window reset so duplicates never arise).
9. Optional: Vertical (top/bottom) handoff + 3+ window mesh topology.
10. Zero console errors & clean teardown on `beforeunload` / `pagehide`.
11. Setup instructions, embedded screenshots, deployment guide, and exact-code answers to README Q01 & Q02 (`SS-06`).

## Required README Questions (`SS-06`)
- **Q01**: Exact `BroadcastChannel` payload fields sent during crossover + exact function/lines adjusting Window B's `y` position when Window B sits lower than Window A.
- **Q02**: Frame-by-frame walkthrough when the ball hits the portal edge + exact mechanism preventing duplicate handoff messages and duplicate balls.

## Aesthetic Mandate (User Task)
- Must NOT look AI-generated ("no AI slop").
- Grounded in real Awwwards editorial/Swiss precision references and local `ui-ux-pro-max` guidelines.
- Distinct visual identity from prior challenges in this repo (`challenges/gatecraft-lite/` dark *Midnight Bench*, `challenges/logstream-50k/` dark *Flight Recorder*).
