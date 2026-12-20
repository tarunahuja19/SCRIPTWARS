# Screenshot Manifest — TASK_03: PORTAL_TAB.JS

Verbatim transcription of all 8 task screenshots (`SS-01` through `SS-08`) and role assignment across the workflow.

| ID | Filename | Source Label | Assigned Workflow Role(s) |
|----|----------|--------------|---------------------------|
| **SS-01** | `media_1797777454201_b4d82fc6.png` | `TASK_03 — PORTAL_TAB.JS` | Plan P1, Ideation, Plan P2, Developer, Submission |
| **SS-02** | `media_1797777468251_11a78dd8.png` | `01_GOALS.TXT` | Research, Plan P2, Developer, README |
| **SS-03** | `media_1797777484168_871fbe9a.png` | `02_REQUIREMENTS.TXT` | Plan P1, Plan P2, Developer, Testing, Guard |
| **SS-04** | `media_1797777516258_fe229f8a.png` | `03_TECHNICAL_DETAILS.MD` | Research, Plan P2, Developer, Testing |
| **SS-05** | `media_1797777530297_5ec863d6.png` | `04_TECH_STACK.TXT` | Research, Ideation, Developer, Guard |
| **SS-06** | `media_1797777549782_0dd6a743.png` | `05_README_QUESTIONS.MD` | Developer (logging/contracts), Testing, Submission (`README.md`) |
| **SS-07** | `media_1797777569817_d74ee787.png` | `USER_STORIES.CHK` (1–10) | Plan P2, Developer, Testing, Guard |
| **SS-08** | `media_1797777584614_19a0c81f.png` | `USER_STORIES.CHK` (4–11) | Testing, Guard, Submission (`README.md` & deploy guide) |

---

## Verbatim Content by Screenshot

### SS-01 (`media_1797777454201_b4d82fc6.png` — `TASK_03 — PORTAL_TAB.JS`)
- Badge: `MODERATE`
- Tags: `HTML`, `CSS`, `JAVASCRIPT`, `BROADCASTCHANNEL API`
- Points: `200 POINTS (CHECKPOINT 1: 100 PTS • CHECKPOINT 2: 100 PTS)`
- Headline: `PORTALTAB (2-WINDOW EDITION) — CROSS-WINDOW PHYSICS HANDOFF`
- Summary: "Code a two-window physics sandbox in Vanilla JavaScript where a moving ball seamlessly travels horizontally between two separate browser windows placed side-by-side on the screen."
- Checkpoints:
  - `Checkpoint 1: 100 PTS — Physics & Peer Discovery`
  - `Checkpoint 2: 100 PTS — Horizontal Portal Handoff & Heartbeat`

### SS-02 (`media_1797777468251_11a78dd8.png` — `01_GOALS.TXT`)
- Master cross-tab communication using the BroadcastChannel API
- Understand browser viewport vs. desktop coordinate systems (`window.screenX`, `window.screenY`, `innerWidth`, `innerHeight`)
- Practice frame-rate-independent motion using `requestAnimationFrame` and delta time
- Handle distributed state cleanup using tab heartbeats when a window closes unexpectedly

### SS-03 (`media_1797777484168_871fbe9a.png` — `02_REQUIREMENTS.TXT`)
- Single-page web app designed to be opened in 2 browser windows placed side-by-side.
- CP1 (100 PTS): ball on HTML5 Canvas or positioned DOM bouncing off viewport walls, click-and-flick launching, auto-discover 2nd window via `BroadcastChannel` with HUD connection status.
- CP2 (100 PTS): side-by-side (left/right) shared edge transfers ball preserving vertical position, velocity, angle; active portal edges glow visually; closing a window triggers heartbeat timeout (within 1–2s) reverting edge to solid wall.

### SS-04 (`media_1797777516258_fe229f8a.png` — `03_TECHNICAL_DETAILS.MD`)
- Pure Vanilla HTML, CSS, JS — no physics engines (Matter.js, Box2D) or frontend frameworks
- Broadcast bounding box periodically & on resize via `new BroadcastChannel('portaltab-sync')`
- Starter `getWindowBounds(id)` pattern using `chromeOffsetY = window.outerHeight - window.innerHeight`, `x: window.screenX`, `y: window.screenY + chromeOffsetY`, `width: window.innerWidth`, `height: window.innerHeight`, `timestamp: Date.now()`
- Smooth leak-free motion loop

### SS-05 (`media_1797777530297_5ec863d6.png` — `04_TECH_STACK.TXT`)
- HTML5 `<canvas>` + compact HUD showing Window ID & peer connection status
- CSS3 full-viewport zero-overflow layout with subtle visual glow indicators along active left/right portal edge
- ES6+ `BroadcastChannel` API, `requestAnimationFrame`, Window geometry APIs, and `crypto.randomUUID()`

### SS-06 (`media_1797777549782_0dd6a743.png` — `05_README_QUESTIONS.MD`)
- Screenshots or short screen recording in `README.md`, plus answers referencing actual functions & code:
  - **QUESTION 01**: "What exact values are you sending over BroadcastChannel when the ball crosses over? If Window B is placed slightly lower than Window A on my screen, show me where you adjust the ball's y position so it lines up."
  - **QUESTION 02**: "Walk me through the exact frame where the ball hits the portal edge. How do you stop the first window from sending multiple handoff messages and spawning duplicate balls?"

### SS-07 (`media_1797777569817_d74ee787.png` — `USER_STORIES.CHK`, `0/11 DONE`, items 1–10)
1. Open same URL in 2 browser windows & auto-discover peer via `BroadcastChannel`
2. Smoothly animated ball with delta-time velocity via `rAF`
3. Click-and-flick (or launch) ball with custom direction & speed
4. Accurately map local viewport coords to shared desktop coords accounting for window chrome offsets
5. Seamlessly transfer ball horizontally between Left/Right windows preserving velocity & vertical alignment
6. Highlight active portal edge visually so users see which side is connected
7. Peer heartbeat so closing one window reverts portal edge to solid wall within 2s
8. "Reset / Spawn Ball" button in case windows are separated
9. (Optional) Support vertical (top/bottom) handoff or 3+ connected windows
10. Zero console errors & clean teardown on `beforeunload`

### SS-08 (`media_1797777584614_19a0c81f.png` — `USER_STORIES.CHK`, items 4–11)
- Repeats items 4–10 from `SS-07`
11. "Document setup instructions (opening two side-by-side windows), include screenshots or a short screen recording in the README, and deploy the live site."
