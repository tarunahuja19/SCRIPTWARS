# Stage 3 — Ideation & Concept Selection

**Assigned Screenshots:** `SS-01`, `SS-05`, `SS-07`

## Explored Concepts
| Concept | Aesthetic & Layout | Anti-Slop Score | Usability / Density | Technical Fit | Weighted Score | Decision |
|---|---|---|---|---|---|---|
| C1 — Paper Ledger | Light warm-gray mainframe printout, serif headers | 8.1 | 7.1 | 8.0 | 7.64 / 10 | Rejected (glare in long ops sessions) |
| **C2 — Flight Recorder** | **Warm charcoal hardware chassis (`#12110F`), recessed black-tape viewport (`#0D0C0A`), horizontal telemetry strip, Okabe-Ito-inspired amber/teal/cyan/vermilion severities with glyphs, hairline borders, zero gradients** | **9.2** | **8.6** | **8.4** | **8.63 / 10** | **Selected** |
| C3 — Air-Traffic Grid | Split 2-pane radar dashboard with right-side inspector drawer | 7.4 | 7.2 | 7.0 | 7.22 / 10 | Rejected (steals horizontal width from log messages) |

## Selected Design System: `C2 — Flight Recorder`
- **No-Slop Rules:** Zero linear/radial gradients, zero purple/indigo/cyan-glow accents, zero `backdrop-filter`/glassmorphism, zero drop shadows (rely on stepped matte luminance and `1px` borders), zero emojis anywhere in UI chrome.
- **Layout Architecture (Horizontal Telemetry Strip):**
  1. Compact instrument header (`44px`): inline SVG recorder mark, `LOGSTREAM // 50K`, stream status indicator (`LIVE` / `PAUSED` / `DETACHED`), Pause/Resume button, subtle `Clear` / `Reset` control.
  2. Horizontal Telemetry Strip: 4 numeric readouts (`TOTAL SEEN`, `FILTERED`, `ACTIVE DOM` showing `Visible / 60 Pool`, `MATCHES` rows) paired directly alongside the recessed 60-bin 1Hz Canvas `ERR`/`WRN` sparkline with legend (`■ ERR` solid bars, `▲ WRN` dashed line).
  3. Filter & Search Control Bar: multi-select severity chips (`ALL`, `DBG`, `INF`, `WRN`, `ERR`) with live per-level counts and glyph+color+label cues; search input (`/`), Regex toggle button (`.*`), inline `role="alert"` validation banner, `Prev`/`Next Match` buttons with `cursor / total` readout.
  4. Recessed Log Tape (`#log-viewport`, `#0D0C0A`): fixed column header strip (`SEQ`, `TIMESTAMP`, `LEVEL`, `SERVICE`, `MESSAGE`), sticky untransformed `#log-stage`, single `#log-layer` translated on GPU, 60 fixed `.log-row` slots (`28px` height), floating `"Jump to Latest (+N)"` pill anchored bottom-right only when detached from tail.
  5. Compact Status Footer: ring-buffer utilization / evicted count, keyboard shortcut legend (`/`, `Enter`, `Shift+Enter`, `Space`, `End`), active zoom-cap notice (auto-highlighted when viewport height hits the `1652px` cap).

## Palette Tokens (verified programmatically in `tests/logstream.test.cjs`)
- Surfaces: `--bg-chassis: #12110F`, `--bg-surface: #191714`, `--bg-tape: #0D0C0A`, `--bg-hover: #221F1B`, `--bg-active: #2B2620`, `--bg-err-row: #231612`, `--bg-warn-row: #211B11`
- Text: `--ink-primary: #EDE8DD`, `--ink-secondary: #C8C0B2`, `--ink-muted: #A69D8E` (elevated to `--ink-secondary` on tinted/active rows to preserve `>= 4.5:1` everywhere)
- Borders: `--border-subtle: #2E2A25` (decorative), `--border-ui: #7D7466` (interactive `>= 3.0:1`)
- Accent & Severities: `--accent: #F2B830`, `DBG · #74BCEB`, `INF │ #32C7A1`, `WRN ▲ #F2B830`, `ERR ■ #FF703D`
- Search Marks & Primary CTA: passive mark `#12110F` on `#F2C964`, active mark `#12110F` on `#FF703D`, primary button `#12110F` on `#F2B830`
- Geometry: `--row-h: 28px`, `--radius: 2px`, font `"Cascadia Mono","SFMono-Regular",ui-monospace,Consolas,monospace`, `tabular-nums`, `@media (prefers-reduced-motion: reduce)`.
