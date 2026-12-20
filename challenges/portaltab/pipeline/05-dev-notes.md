# 05 — Developer Notes (`challenges/portaltab/`)

- **Visual Theme:** *Calibrated Optical Bench* — light cotton drafting paper (`#F4F1EA`), vellum chips (`#FAF8F3`), teal optical portals (`#006E8C`/`#0086A8`), vermilion ceramic sphere (`#B82E22`/`#861E15`). Zero dark neon/glass/purple/emoji/AI-slop; CIELAB ΔE76 = `90.75` vs GateCraft, `90.14` vs LogStream.
- **Classic `<script defer>` Architecture:** Zero external dependencies, zero build step, dual-env UMD-lite modules (`constants.js`, `geometry.js`, `protocol.js`, `physics.js`, `renderer.js`, `app.js`) shared directly between browser and `node:test`.
- **Bonus #9 Features Included:** Full 4-edge portal detection (`left`, `right`, `top`, `bottom`) supporting vertical stacks and 3+ window meshes with deterministic tie-breaking (`|gap|` asc → `overlap` desc → `peerId` asc).
- **Visual Polish Applied After Screenshot Inspection:** Shifted `Y`-axis ruler stamps from `x=8` to `x=34` whenever a left portal is active so `Y480` never collides with `PORTAL · <id>`; widened `.popover` to `344px` (preventing packet line truncation) and lowered `top: 100px` at `<= 720px` so popovers clear wrapped HUD controls cleanly.
- **Read-Only Debug Hook:** `window.__PORTALTAB_DEBUG__.getState()` exposes read-only snapshots for automated dual-tab CDP testing without exposing mutation paths.
- **No Unapproved Changes:** `challenges/gatecraft-lite/` and `challenges/logstream-50k/` remain completely untouched.
