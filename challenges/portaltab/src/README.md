# PortalTab — Cross-Window Football Pitch

A zero-dependency Vanilla HTML, CSS, and JavaScript physics sandbox where a sphere travels seamlessly across separate browser windows placed side-by-side (and vertically stacked or in 3+ window meshes) using the `BroadcastChannel` API.

Styled as a **Sunlit Stadium Football Pitch** — alternating desktop-locked mowed turf stripes (`#3E8E4C` / `#357E42`) that align physically across browser windows, crisp painted chalk touchlines & penalty boxes, a **white halfway-line portal seam** where side-by-side windows unite two semicircles into **one complete center circle** (`LINK · <id>` horizontal capsule, zero harsh neon blue bar), a **spinning classic soccer football** whose panel angle stays synced across windows using desktop coordinates, **chalk/turf edge-impact burst animations** (double shockwave rings, gold wall flash, fluttering green grass blades, puffing white chalk dust, and squash-and-stretch rebound), rounded frosted Cloud-White HUD pills, and a Trophy Gold `Reset / Spawn Ball` button. When the football is active in a peer window, the empty pitch stays completely clean (zero `"Ball is active in peer window"` clutter).

![Side-by-side PortalTab windows united into one sunlit football stadium pitch with matching halfway center circle and spinning soccer football](docs/screenshots/portal-dual.png)

![Football bouncing off the top touchline with double chalk-gold shockwave rings, turf blade spray, edge flash, and squash-and-stretch](docs/screenshots/football-bounce.png)

![Calibration minimap popover](docs/screenshots/calibration-inspector.png)

![Protocol Inspector showing live handoff packets](docs/screenshots/protocol-inspector.png)

## Features
- **Horizontal & Vertical (Bonus) + 3+ Window Mesh (Bonus):** Automatically detects overlapping `left`, `right`, `top`, and `bottom` edges across any number of open windows (`-40px <= gap <= 48px`, `overlap >= 2 * radius`), with deterministic tie-breaking (`|gap|` asc → `overlap` desc → `peerId` asc).
- **Desktop-Locked Drafting Grid:** Every window draws `24px`/`120px` drafting lines anchored to shared desktop coordinates (`screenX`, `screenY + chromeOffsetY`), so lines match up physically across bezels.
- **Dual Launch Controls:** Click and flick the sphere directly (6-sample / `120ms` velocity ring buffer), or click-drag empty canvas to pull back a slingshot vector with live `px/s` and angle readout. Also supports Arrow-key nudges and `Space` to reset.
- **Peer Heartbeat & Graceful Cleanup:** `setInterval` heartbeat every `300ms` (never tied to `rAF`), peer expiry at `1750ms` (`< 2s`), and idempotent `BYE` + close on `pagehide` and `beforeunload`.
- **Calibration Minimap & Protocol Inspector:** Default-closed popovers showing proportional desktop window rects, `chromeY`/`sideBorder`/`dpr` readouts, manual `dx`/`dy` sliders, docked-DevTools `wide-chrome` / Firefox RFP warnings, and live `HANDOFF`/`ACK`/`BALL_TRANSIT` packet traces.
- **Zero Dependencies / Zero Build Step:** Pure Vanilla JS using classic `<script defer>` modules.

## Running Two Windows Side-by-Side
> **Important:** Serve over `http://localhost` (not `file://`) — browsers isolate `BroadcastChannel` across opaque `file://` origins. An inline warning banner appears if opened over `file://`.

```powershell
# From challenges/portaltab/src/ using Node.js (safe localhost-only static server)
node -e "const h=require('http'),f=require('fs'),p=require('path'),r=process.cwd(),m={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml'};h.createServer((q,s)=>{const u=q.url.split('?')[0],fp=p.resolve(r,u==='/'?'index.html':u.replace(/^\/+/,''));if(!fp.startsWith(r+p.sep)&&fp!==r){s.writeHead(403);return s.end('Forbidden');}f.readFile(fp,(e,d)=>{if(e){s.writeHead(404);return s.end('Not Found');}s.writeHead(200,{'Content-Type':m[p.extname(fp)]||'application/octet-stream'});s.end(d);});}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'));"
```

1. Open `http://127.0.0.1:4173` in **two separate browser windows** (not two tabs).
2. Drag Window A and Window B side-by-side so their vertical edges sit within `48px` (or stack Window C underneath for a 3-window mesh).
3. Both HUDs switch from `SOLO` to `1 PEER` and the overlapping aperture illuminates with optical teal vernier ticks (`PORTAL · <id>`).
4. Flick or slingshot the ball across the portal, or close one window to watch the edge revert to a solid wall (`BYE` instant, abrupt close `<= 1.75s`).

## Question 01 — Exact `HANDOFF` Payload & Lower-Window Y Alignment
When the ball crosses a connected edge, `beginHandoff()` in `js/physics.js` converts the local position to shared desktop coordinates via `Geometry.localToDesktop(ball.x, ball.y, bounds)` and returns the exact object sent over `BroadcastChannel('portaltab-sync')` (wrapped by `protocol.send('HANDOFF', ...)` with `v: 1`, `type: 'HANDOFF'`, `senderId`, and `sentAt`):

```js
{
  v: 1,
  type: 'HANDOFF',
  senderId: '<windowA-uuid>',
  sentAt: Date.now(),
  handoffId: '<uuid>',
  targetId: '<windowB-uuid>',
  ballId: '<ball-uuid>',
  epoch: nextEpoch,
  fromEdge: 'right',
  toEdge: 'left',
  screenX: desktop.x,   // boundsA.x + ball.x
  screenY: desktop.y,   // boundsA.y + ball.y
  vx: snapshot.vx,
  vy: snapshot.vy,
  radius: snapshot.radius
}
```

If **Window B is placed slightly lower than Window A** on the screen, `boundsB.y > boundsA.y`. In `js/geometry.js`, `mapHandoffToLocal(payload, targetBounds, entryEdge, radius)` calls `desktopToLocal(payload.screenX, payload.screenY, targetBounds)`:

```js
// js/geometry.js
y = clamp(payload.screenY - targetBounds.y, r, targetBounds.height - r);
x = 0; // entering through left edge
```

For example, in our live CDP check (`boundsA.y = 132`, `boundsB.y = 212`, `+80px` lower), a ball crossing Window A at `screenY = 353` (`localY = 221`) enters Window B at `353 - 212 = 141px`, staying physically aligned across the bezel while keeping `vx` and `vy` intact.

## Question 02 — Exact Crossing Frame & Duplicate-Ball Prevention
Inside `stepSingleSubstep()` (`js/physics.js`), each fixed substep (`FIXED_DT = 1/120`, substepped whenever `speed * subDt > radius * 0.4`) checks the ball only along edges where velocity points **outward** (`isExitingEdge`), portal rim clearance holds (`start + r <= perp <= end - r`), and `entryGraceEdge !== edge`:

1. **Pre-crossing (rim past edge):** Emits visual-only `BALL_TRANSIT` ghosts (`expiresAt = now + 180ms`) so the neighbor can preview the incoming sphere without taking ownership.
2. **Exact crossing frame (center past edge, e.g., `x >= bounds.width`):** Calls `beginHandoff()`, which atomically transitions `state.ownerState` from `'owned'` to `'pending_handoff'`, sets `state.ball = null`, increments `epoch`, stores `state.pendingRollback`, and returns `{ handoffEvent }`. Both the inner substep loop and outer `stepPhysics()` loop immediately `break` and clear `state.accumulator = 0`, making it impossible for Window A to send a second `HANDOFF` on the same frame or subsequent frames.
3. **Receiver deduplication:** `protocol.js` records `msg.handoffId` inside `seenHandoffs` (`DEDUP_TTL_MS = 10000`, capped at `256`). If a duplicate arrives, `protocol.js` returns an idempotent `HANDOFF_ACK` (`duplicate: true`) without calling `onHandoff()` again.
4. **Epoch & ACK safety:** Window B sends both `HANDOFF_ACK` and `BALL_CLAIM` (with `epoch`). Window A clears `pendingRollback` and transitions to `'absent'`. If the peer vanishes mid-handoff, Window A rolls back cleanly (axis-generic reflection across `left`/`right`/`top`/`bottom`) either immediately on `BYE` or after `ACK_TIMEOUT_MS = 500`.

## Running Tests
From `challenges/portaltab/`:
```powershell
node --test tests/portaltab.test.cjs
```

## Deployment
No build step is required. Publish this `src/` folder (or `08-submission/site/`) to any HTTPS static host (GitHub Pages, Netlify, or Vercel — see `../08-submission/DEPLOY.md`). No live URL is fabricated here; deploy with your own hosting account.
