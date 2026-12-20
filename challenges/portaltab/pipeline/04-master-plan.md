# 04 — Master Plan (P2)

Authoritative architecture and contract specification for `challenges/portaltab/`.

## 1. File Tree
```
challenges/portaltab/
├── inputs/
│   ├── screenshot-manifest.md
│   └── extracted-brief.md
├── pipeline/
│   ├── 01-initial-plan.md
│   ├── 02-research.md
│   ├── 03-ideation.md
│   ├── 04-master-plan.md
│   ├── 05-dev-notes.md
│   └── 06-test-report.md
├── src/
│   ├── index.html
│   ├── styles.css
│   ├── README.md
│   ├── docs/screenshots/
│   │   ├── solo-bench.png
│   │   ├── dual-window-portal.png
│   │   └── calibration-inspector.png
│   └── js/
│       ├── constants.js
│       ├── geometry.js
│       ├── protocol.js
│       ├── physics.js
│       ├── renderer.js
│       └── app.js
└── tests/
    └── portaltab.test.cjs
```

## 2. Module Contracts (Classic `<script defer>` Dual-Env UMD-Lite)
1. **`js/constants.js`**: Shared frozen constants (physics, protocol timings, portal thresholds, palette colors mirroring CSS tokens).
2. **`js/geometry.js`**:
   - `getWindowBounds(id, calOffset, win)` — prefers non-RFP-zeroed `mozInnerScreenX/Y`; else `rawSide = (outerW - innerW) / 2`, `sideBorder = (rawSide > 0 && rawSide <= 16) ? rawSide : 0`, `chromeY = Math.max(0, outerH - innerH - sideBorder)`; flags `anomaly: 'wide-chrome'` if `outerW - innerW > 32`, `anomaly: 'rfp-zero'` if RFP zeroes geometry. Never clamps negative `screenX`/`screenY`.
   - `localToDesktop(x, y, bounds)` / `desktopToLocal(screenX, screenY, bounds)`.
   - `detectPortals(self, peers, radius)` — all 4 edges (`left`, `right`, `top`, `bottom`) + 3+ window mesh; `-40 <= gap <= 48`, `overlap >= 2 * radius`; deterministic tie-break: `|gap|` asc → `overlap` desc → `peerId` asc (code-unit order).
   - `mapHandoffToLocal(payload, targetBounds, edge, radius)` — maps perpendicular axis strictly via `screenY - targetBounds.y` (horizontal) or `screenX - targetBounds.x` (vertical); clamps perpendicular position inside `[radius, span - radius]` and enters cleanly on the target edge.
3. **`js/protocol.js`**:
   - `new BroadcastChannel('portaltab-sync')`, `v: 1`.
   - `createWindowId()` — `crypto.randomUUID()` first, `crypto.getRandomValues` RFC4122 v4 fallback.
   - Timings: `HEARTBEAT_MS = 300` (`setInterval`), `PEER_TIMEOUT_MS = 1750`, `BOUNDS_POLL_MS = 100`, `ACK_TIMEOUT_MS = 500`, `STARTUP_ELECT_MS = 200`, `DEDUP_TTL_MS = 10000`, `DEDUP_MAX = 256`, `TRANSIT_TTL_MS = 180`.
   - Messages: `HELLO`, `STATE`, `BYE`, `HANDOFF`, `HANDOFF_ACK`, `BALL_TRANSIT`, `BALL_CLAIM`, `RESET`.
   - `seenHandoffs` TTL + max-size eviction map; graceful handling if `BroadcastChannel` throws or is unavailable (`file://`).
   - Idempotent `close()` sending `BYE` once.
4. **`js/physics.js`**:
   - `BALL_RADIUS = 20`, `FIXED_DT = 1/120`, `MAX_FRAME_DT = 0.05`, `MAX_SPEED = 1800`, `RESTITUTION = 0.985`, `DRAG_PER_SEC = 0.03`.
   - Substeps whenever `speed * subDt > radius * 0.4`.
   - Ownership FSM: `'absent' | 'owned' | 'pending_handoff'`.
   - Center crossing (`x>=w`, `x<=0`, `y>=h`, `y<=0`) only when velocity exits that edge, rim clearance holds (`start + r <= perp <= end - r`), and `entryGraceEdge !== edge`.
   - Same-frame lock (`owned -> pending_handoff`), returning handoff packet and halting remaining substeps.
   - Axis-generic rollback reflection on all 4 edges if `ACK_TIMEOUT_MS` elapses without `HANDOFF_ACK` or `STATE`/`BALL_CLAIM` for `(ballId, epoch)`.
   - `BALL_CLAIM` / `STATE` collision tie-break: higher `epoch` wins; equal `epoch` breaks deterministically by lower `ownerId`.
   - Grab-and-flick ring buffer (6 samples / 120ms) velocity estimator + pull-back slingshot estimator.
5. **`js/renderer.js`**:
   - DPR capped `<= 2`, reacts to `matchMedia('(resolution: <dpr>dppx)')`.
   - Desktop-locked `24px` / `120px` drafting grid flowing across bezel gap.
   - Solid bezel `#6B6558` vs. glowing `#0086A8`/`#006E8C` aperture strictly over `[start, end]` with machined end-caps and vernier ticks.
   - Ceramic vermilion sphere (`#B82E22` / `#861E15`), contact shadow, 10-dot trail, wall ripple, split `BALL_TRANSIT` ghost (all motion enhancements respect `prefers-reduced-motion: reduce`).
   - Slingshot/flick vector arrow + live speed/angle readout pill.
   - Minimap canvas renderer inside Calibration popover (live proportional desktop rects + active portal segments).
6. **`js/app.js`**:
   - Ties geometry, protocol, physics, renderer, lifecycle (`pagehide`, `beforeunload`, `pageshow`, `visibilitychange`, `resize`), leader election (`STARTUP_ELECT_MS = 200` — lowest `windowId` with no live ball spawns 1 ball), keyboard controls (`Space`, `Arrow` keys, `Escape` closes popovers), and packet ring buffer inspector.
   - Zero `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write` / `eval` / `console.*`.

## 3. WCAG 2.1 Color Token Sheet (`src/styles.css`)
- `--paper: #F4F1EA` | `--vellum: #FAF8F3`
- `--grid-minor: #E6E1D6` | `--grid-major: #D6CFC0` (decorative grid only)
- `--rule-ui: #7A7467` (border/stroke `>= 3:1` only) | `--solid-wall: #6B6558`
- `--ink: #17191C` | `--ink-muted: #51565E` | `--ink-soft: #606469`
- `--portal: #006E8C` (text + indicator) | `--portal-glow: #0086A8` (stroke/glow only)
- `--sphere: #B82E22` | `--sphere-dark: #861E15`
- `--ok: #1F6E4A` | `--warn: #8F5800` | `--bad: #A62121`

All rendered foreground/background pairs are automatically verified in `tests/portaltab.test.cjs` against WCAG 2.1 (`>= 4.5:1` for text, `>= 3.0:1` for UI borders/strokes).

## 4. Verification Gates
1. `node --check` on every `.js`/`.cjs` file.
2. `node --test challenges/portaltab/tests/portaltab.test.cjs` (unit + distributed simulation + static hygiene + WCAG contrast).
3. Headless Chrome CDP 2-tab (and 3-tab mesh) live test over local `127.0.0.1` HTTP server checking genuine `BroadcastChannel('portaltab-sync')`, mocked multi-window offsets, horizontal/vertical crossings, `< 2s` timeout revert, zero console errors/exceptions/failed requests.
4. Screenshot generation & visual inspection via `read_file`.
