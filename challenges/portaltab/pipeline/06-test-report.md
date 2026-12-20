# 06 — Test Report (`challenges/portaltab/`)

## Automated Verification
- **`node --check`** on updated `src/js/constants.js` and `src/js/renderer.js` (plus unchanged `geometry.js`, `protocol.js`, `physics.js`, `app.js`, and `tests/portaltab.test.cjs`): **7/7 exit `0`**.
- **`node --test challenges/portaltab/tests/portaltab.test.cjs`**: **10/10 PASS** (`0` fail, `0` skipped, `199.2ms`):
  1. `getWindowBounds` (DWM `sideBorder=8`, negative multi-monitor coords, DevTools `wide-chrome` clamp, Gecko `mozInnerScreenX/Y`, RFP zero-geometry).
  2. `detectPortals` (horizontal, vertical bonus, 3-window mesh bonus, gap `-40..48`, overlap `>= 2*r`, deterministic tie-break).
  3. `mapHandoffToLocal` (`+80px` lower Window B Y alignment — Q01).
  4. Physics (`dt` clamp `0.05s`, fast-flick `1800 px/s` anti-tunneling substep, rim clearance corner bounce, `entryGrace` preventing `gap > 0` ping-pong).
  5. Axis-generic `ACK_TIMEOUT_MS = 500` rollback across all 4 edges.
  6. Two-window `BroadcastChannel` simulation: **50 back-and-forth crossings, 0 duplicate balls**, `PEER_TIMEOUT_MS = 1750 < 2000` expiry reverting edge to solid wall, `BALL_CLAIM` suppressing pending rollback.
  7. Startup leader election spawning strictly **1** ball across simultaneous tabs + duplicate `HANDOFF` dedup w/ idempotent ACK + `DEDUP_TTL_MS` eviction.
  8. `createWindowId` (`crypto.randomUUID()` + `getRandomValues` RFC4122 v4 fallback).
  9. Static hygiene (zero external URLs except SVG xmlns & user-facing `http://localhost` hint, zero `@import`/`@font-face`, zero banned engines/frameworks, zero unsafe DOM/JS sinks, zero `console.*`, zero network calls).
  10. Sunlit Stadium Pitch WCAG 2.1 AA contrast across 11 pairs (`goldInk/gold: 8.63:1`, `ink/vellum: 14.58:1`, `chalk/pitch: 3.96:1`).

## Live Headless Chrome Dual-Tab CDP Verification (`http://127.0.0.1` + `file://`)
- `SIDE_BY_SIDE_A`: `owner: "owned"`, `peers: 1`, `right: true`; `SIDE_BY_SIDE_B`: `owner: "absent"`, `peers: 1`, `left: true` (clean empty grass — zero `"Ball is active in peer window"` text!).
- `BOUNCE_STATE`: Top wall impact confirmed (`bounced: true`, `y: 39`, `vy: 749`) — double chalk/gold shockwave, wall flash, turf blades, chalk puffs, and football squash-and-stretch visibly verified in `football-bounce.png`.
- `POST_HANDOFF` / `LIVE_HANDOFF_TO_B`: `true` (`aOwner: "absent"`, `aBall: null`, `bOwner: "owned"`).
- `FILE_ORIGIN_PEERS`: `0` (safe isolated fallback).
- `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of `portal-dual.png` and `football-bounce.png` confirmed seamless grass stripes & center circle across windows, clean `LINK · <id>` chalk capsules, frosted white/gold stadium buttons, zero `Y480` overlap, and lively bounce impact FX.

## Unverified Aspects
- Real OS multi-monitor / fractional DPI window dragging across two physical desktop windows (tested via mocked `screenX`/`screenY`/`outerWidth`/`outerHeight` in multi-tab Chrome CDP).
- Non-Chromium browsers (Firefox/Safari) and real HTTPS production deploy URL (pending user deploy).
