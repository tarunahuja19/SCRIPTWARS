# 07 — Guard Audit Report (`challenges/portaltab/`)

**Verdict:** **PASS (16/16 Rules PASS)**

| Rule | Source | Status | Evidence |
|---|---|---|---|
| `RULE-01` Pure Vanilla HTML/CSS/JS | `SS-04` | **PASS** | Zero external deps, zero physics engines (`Matter.js`, `Box2D`), zero frameworks, zero CDNs/fonts (`portaltab.test.cjs` #9) |
| `RULE-02` `BroadcastChannel('portaltab-sync')` | `SS-04`, `SS-05` | **PASS** | `src/js/constants.js:34`, `src/js/protocol.js:165-182` |
| `RULE-03` Desktop coords & `chromeOffsetY` | `SS-02`, `SS-04` | **PASS** | `src/js/geometry.js:52-113` (bounded `sideBorder <= 16`, `wide-chrome`, `rfp-zero`, negative coords preserved) |
| `RULE-04` `rAF` + clamped `dt` + anti-tunneling | `SS-02`, `SS-03` | **PASS** | `src/js/physics.js:461-493` (`FIXED_DT = 1/120`, `MAX_FRAME_DT = 0.05`, substep `0.4 * r`) |
| `RULE-05` Wall bounce & click-flick launch | `SS-03`, `SS-07` #3 | **PASS** | `src/js/physics.js:421-437, 506-529`, `src/js/app.js:492-593` (flick + slingshot + Arrow keys) |
| `RULE-06` Horizontal portal handoff preserving y/v/angle | `SS-03`, `SS-07` #5 | **PASS** | Verified in 50-crossing Node test + live dual-tab Chrome CDP (`y: 141.06`, `vx: 522.17`, `vy: -73.58`) |
| `RULE-07` Single-owner / zero duplicate balls | `SS-06` Q02 | **PASS** | Atomic `owned -> pending_handoff -> absent` lock, `seenHandoffs` TTL dedup, `epoch` `BALL_CLAIM`, startup leader election |
| `RULE-08` Glowing active portal edge | `SS-03`, `SS-05` | **PASS** | `src/js/renderer.js` (white halfway line + matching center-circle halves + animated gold flow dashes + `LINK · <id>` capsule strictly on `[start, end]`) |
| `RULE-09` Heartbeat timeout `< 2s` | `SS-03`, `SS-07` #7 | **PASS** | `HEARTBEAT_MS = 300` on `setInterval`, `PEER_TIMEOUT_MS = 1750 < 2000`, verified live close revert |
| `RULE-10` Reset / Spawn Ball button | `SS-07` #8 | **PASS** | `src/index.html:41`, `src/js/app.js:354-368` (cross-window `RESET` broadcast + clears active flick drag) |
| `RULE-11` Vertical & 3+ window mesh bonus | `SS-07` #9 | **PASS** | `src/js/geometry.js:203-243`, verified live `MESH_3WIN` (`peersA: 2`, `rightConnected`, `bottomConnected`) |
| `RULE-12` `pagehide`/`beforeunload` cleanup & 0 errors | `SS-07` #10 | **PASS** | `src/js/app.js:645-660`, `src/js/protocol.js:534-560`; live CDP `CONSOLE_ERRORS: []`, `EXCEPTIONS: []`, `FAILED_REQS: []` |
| `RULE-13` `crypto.randomUUID()` + fallback | `SS-05` | **PASS** | `src/js/protocol.js:32-65` (`randomUUID()` first, `getRandomValues` RFC4122 v4 fallback) |
| `RULE-14` Security & XSS hygiene | Baseline | **PASS** | Zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval`/`new Function`/`javascript:`/`console.*` |
| `RULE-15` Sunlit Stadium Pitch & WCAG 2.1 AA contrast | User + Baseline | **PASS** | Football pitch (`#3E8E4C`/`#357E42`), spinning football, chalk/turf edge-bounce FX, frosted Cloud-White + Trophy Gold buttons (`8.63:1`), 11/11 WCAG pairs pass, clean empty peer pitch |
| `RULE-16` README Q01/Q02, setup docs, screenshots, deploy-ready | `SS-06`, `SS-08` | **PASS** | Exact symbol citations in `src/README.md`, 4 real PNG screenshots, `08-submission/` staged with SHA-256 parity and zero fabricated live URL |
