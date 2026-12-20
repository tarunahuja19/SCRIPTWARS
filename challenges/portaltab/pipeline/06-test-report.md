# 06 — Test Report (`challenges/portaltab/`)

## Automated Verification
- **`node --check`** on all 6 `src/js/*.js` files + `tests/portaltab.test.cjs`: **7/7 exit `0`**.
- **`node --test challenges/portaltab/tests/portaltab.test.cjs`**: **10/10 PASS** (`0` fail, `0` skipped, `156.2ms`):
  1. `getWindowBounds` (DWM `sideBorder=8`, negative multi-monitor coords, DevTools `wide-chrome` clamp, Gecko `mozInnerScreenX/Y`, RFP zero-geometry).
  2. `detectPortals` (horizontal, vertical bonus, 3-window mesh bonus, gap `-40..48`, overlap `>= 2*r`, deterministic tie-break).
  3. `mapHandoffToLocal` (`+80px` lower Window B Y alignment — Q01).
  4. Physics (`dt` clamp `0.05s`, fast-flick `1800 px/s` anti-tunneling substep, rim clearance corner bounce, `entryGrace` preventing `gap > 0` ping-pong).
  5. Axis-generic `ACK_TIMEOUT_MS = 500` rollback across all 4 edges.
  6. Two-window `BroadcastChannel` simulation: **50 back-and-forth crossings, 0 duplicate balls**, `PEER_TIMEOUT_MS = 1750 < 2000` expiry reverting edge to solid wall, `BALL_CLAIM` suppressing pending rollback.
  7. Startup leader election spawning strictly **1** ball across simultaneous tabs + duplicate `HANDOFF` dedup w/ idempotent ACK + `DEDUP_TTL_MS` eviction.
  8. `createWindowId` (`crypto.randomUUID()` + `getRandomValues` RFC4122 v4 fallback).
  9. Static hygiene (zero external URLs except SVG xmlns & user-facing `http://localhost` hint, zero `@import`/`@font-face`, zero banned engines/frameworks, zero unsafe DOM/JS sinks, zero `console.*`, zero network calls).
  10. WCAG 2.1 AA contrast across all 14 text pairs (`>= 4.5:1`) and 4 UI border/stroke pairs (`>= 3.0:1`).

## Live Headless Chrome CDP Verification (`http://127.0.0.1`)
- Real multi-tab Chrome (`BroadcastChannel('portaltab-sync')`) with `--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows`:
  - `SOLO`: `ownerState: "owned"`, `chromeY: 72`, `sideBorder: 8`, `bounds: (80, 132) 640×560`.
  - `DUAL_DISCOVERY`: `peersA: 1`, `peersB: 1`, `portalRightA: { gap:16, start:80, end:560 }`, `portalLeftB: { gap:16, start:0, end:480 }`, `totalBalls: 1`.
  - `CROSSED_TO_B`: `crossedToB: true`, `ballInB: { epoch:2, x:0, y:141.06, vx:522.17, vy:-73.58 }`, `ballInBAfter140ms: { x:104.11, y:126.38 }`, `stateA: "absent"`, `ballA: null`, `packetsA: 8`, `packetsB: 7`.
  - `PROTOCOL_INSPECTOR_ROWS`: `24`.
  - `MESH_3WIN`: `peersA: 2`, `rightConnected: true`, `bottomConnected: true`.
  - `PEER_B_CLOSED_REVERTED`: `true` (reverted cleanly within `< 2s`).
  - `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []`.
- Visual inspection of all 4 final PNGs (`solo-bench.png`, `dual-window-portal.png`, `calibration-inspector.png`, `protocol-inspector.png`) confirmed crisp alignment, legible typography, zero overlap, zero packet truncation, and grid continuity straight across the 16px bezel gap.

## Unverified Aspects
- Real OS multi-monitor / fractional DPI window dragging across two physical desktop windows (tested via mocked `screenX`/`screenY`/`outerWidth`/`outerHeight` in multi-tab Chrome CDP).
- Non-Chromium browsers (Firefox/Safari) and real HTTPS production deploy URL (pending user deploy).
