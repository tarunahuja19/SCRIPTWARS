# Stage 2 — Research

**Assigned Screenshots:** `SS-02`, `SS-04`, `SS-05`

## Curated Visual References (Anti-AI-Slop)
- **`RES-01a` — Terminal Industries** (`https://www.awwwards.com/sites/terminal-industries`): Awwwards SOTD (Sep 3, 2025) + Developer Award (REJOUICE® & Propagande). Industrial yard-operations telemetry aesthetic: flat dark surfaces, crisp monospace readouts, structural hairline grid, restrained warm amber/industrial accents, zero decorative glass or neon gradients.
- **`RES-01b` — Monospace** (`https://www.awwwards.com/sites/monospace`): Awwwards Honorable Mention (Feb 4, 2025, maneuver). Code-centric tooling discipline: monospace hierarchy, `tabular-nums`, tight functional chrome where data dominates the canvas.

## Local `ui-ux-pro-max` Guidance Applied
Source DB: `C:/Users/TARUN/.gemini/config/skills/ui-ux-pro-max-skill/src/ui-ux-pro-max/data/` (Python launcher is blocked on this Windows host, so rules were consulted from the local skill reference data):
- **Styles (`styles.csv` rows 1/4/7/12):** Favor functional flat minimalism / brutalist industrial grids; explicitly reject glassmorphism, aurora gradients, neumorphism, and decorative drop shadows.
- **Typography (`typography.csv` rows 9/17/42):** System monospace stack with `font-variant-numeric: tabular-nums` for aligned columns and zero external font CLS/offline risk.
- **UX Guidelines (`ux-guidelines.csv` rows 9/13/19/28/36/37/41/44):** Visible focus rings (`:focus-visible`), `prefers-reduced-motion: reduce`, non-color-only status cues (glyph + text + color), inline validation (`role="alert"`), virtualized list performance, CLS prevention via fixed row height, accessible contrast (`>= 4.5:1` text, `>= 3.0:1` UI borders/icons).
- **Charts (`charts.csv` rows 1/2):** Compact real-time time-series sparkline with explicit legend, distinct color + stroke style (solid bar vs dashed line) for color-blind accessibility, and `aria-label` summary.

## Technical & Security References
- **`RES-05` — CSS `contain` & `will-change`** (`https://developer.mozilla.org/docs/Web/CSS/contain`, `https://developer.mozilla.org/docs/Web/CSS/will-change`): Apply `contain: strict` on fixed-height `.log-row` slots and put `will-change: transform` on the single `#log-layer` container (1 composite layer per frame instead of 60 per-row GPU layers).
- **`RES-07` — Highlighting Alternatives** (`https://developer.mozilla.org/docs/Web/API/CSS_Custom_Highlight_API`): Considered CSS Custom Highlight API, rejected for baseline compatibility / `file://` predictability in favor of reusable XSS-safe `DocumentFragment` (`createTextNode` + `<mark class="match-mark">`) cleared automatically on pool recycle and skipped entirely when search is empty.
- **`RES-08` — OWASP ReDoS Defense** (`https://owasp.org/www-community/attacks/Regular_expression_Denial_of_Service`): Combine query length limit (`<= 120`), literal `indexOf` default, static dangerous-pattern rejection (nested quantifiers, backreferences, overlapping alternations such as `(a|aa)+`, `.*.*.*=`, `a+a+a+$`), per-line match cap (`2000` chars), and `50ms` wall-clock abort guard.
