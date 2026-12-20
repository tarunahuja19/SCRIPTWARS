# 02 — Research & Design References

## 1. Visual & Awwwards References (Anti-AI-Slop Grounding)
Verified directly via web search against `awwwards.com`:
- **Dieter Rams: 10 Principles for Good Design** (Readymag) — *Awwwards Site of the Day, Jan 10, 2018*. Grid-based layout, restrained typography, functional negative space, industrial-instrument clarity (`https://www.awwwards.com/sites/dieter-rams-site`).
- **Luminaire Authentik** (Leeroy) — *Awwwards Site of the Day*. Bespoke lighting platform emphasizing tactile material fidelity and crisp interactive polish.
- **HEAVN One** — *Awwwards Site of the Day, Nov 21, 2024*. Hybrid desk/daylight luminaire presentation with disciplined minimal layout and calm physical motion.
- Curated reference hubs: Awwwards Minimal & Swiss web showcases (`https://www.awwwards.com/websites/minimal/`, `https://www.awwwards.com/websites/switzerland/`).

## 2. Local `ui-ux-pro-max` Database Verification
Verified directly inside `C:\Users\TARUN\.gemini\config\skills\ui-ux-pro-max-skill\src\ui-ux-pro-max\data\`:
- `styles.csv` **#1** (`Minimalism & Swiss Style`): clean, spacious, functional, high contrast, grid-based, essential.
- `styles.csv` **#50** (`Swiss Modernism 2.0`): modular, asymmetric, rational, mathematical spacing, single disciplined accent.
- `products.csv` **#185** (`Research Lab / University Department`): recommends Swiss Modernism clarity with structured precision metadata.
- `typography.csv` **#9** (`Developer Mono`) & **#42** (`Dashboard Data`): Mono + Sans pairing for technical precision tools. **Adaptation**: Zero external Google Font requests — implemented via native system optical-sans + tabular-mono fallback stacks (`"Segoe UI", "Helvetica Neue", ui-sans-serif, system-ui, sans-serif` and `ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace`).

## 3. Technical Engineering Precedents & Browser Geometry Research
- **Cross-window coordinate precedent**: `bgstaal/multipleWindow3dScene` (demonstrates shared desktop coordinates using `screenX/Y` polling because browsers emit no native `window.move` event — adapted here to `BroadcastChannel('portaltab-sync')` instead of `localStorage`).
- **Fixed-timestep physics**: Glenn Fiedler, *Fix Your Timestep* — accumulator pattern with `FIXED_DT = 1/120`, frame delta clamp `MAX_FRAME_DT = 0.05`, and spatial substepping so high-speed flicks never tunnel through walls or portal rims.
- **Chrome offset pitfalls**:
  - Windows DWM / Chrome invisible resize borders create `outerWidth - innerWidth` around `16px` (`sideBorder ≈ 8px`). The bottom border thickness roughly equals `sideBorder`, so `chromeY = Math.max(0, outerHeight - innerHeight - sideBorder)` improves vertical alignment over naive `outerHeight - innerHeight`.
  - Side-docked DevTools inflate `outerWidth - innerWidth > 32px`; blindly dividing by 2 corrupts `chromeY`. Clamp `sideBorder` to `0` when `rawSide <= 0 || rawSide > 16` and raise `anomaly = 'wide-chrome'` so the user gets an honest calibration warning.
  - Firefox exposes `mozInnerScreenX` / `mozInnerScreenY` (exact viewport origin in desktop pixels), except under ResistFingerprinting (RFP) where geometry is zeroed (`0, 0` with `outerWidth === innerWidth`). Detect and flag `anomaly = 'rfp-zero'`.
  - Multi-monitor desktops routinely report negative `screenX`/`screenY` on left/upper monitors — never clamp coordinates to `>= 0`.
- **Lifecycle & throttling**:
  - Unfocused windows throttle `requestAnimationFrame` severely; heartbeat emission (`300ms`) MUST run on `setInterval`.
  - Timeout `PEER_TIMEOUT_MS = 1750` guarantees the `< 2s` requirement (`SS-03`, `SS-07` #7) even with 1–2 delayed timer ticks.
  - Send `BYE` idempotently on both `pagehide` (supports bfcache) and `beforeunload`, re-announce `HELLO` on `pageshow`, and sync immediately on `visibilitychange -> visible`.
  - `crypto.randomUUID()` is unavailable on plain HTTP LAN origins in older/non-secure contexts; keep it as primary (`SS-05`) with `crypto.getRandomValues` RFC4122 v4 fallback.
- **Sibling palette differentiation**:
  - `challenges/gatecraft-lite/` (*Midnight Bench*) — dark.
  - `challenges/logstream-50k/` (*Flight Recorder*) — dark.
  - `challenges/portaltab/` (*Calibrated Optical Bench*) — warm light archival paper (`#F4F1EA`) yielding massive visual separation (reported ΔE76 ≈ `90+` vs both dark siblings).
