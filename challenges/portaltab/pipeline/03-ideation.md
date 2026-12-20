# 03 — Concept Ideation & Selection

Three non-AI-slop directions evaluated against: (a) visual distinctiveness vs. sibling dark challenges, (b) physics readability across side-by-side bezels, (c) minimal HUD footprint (`>= 92%` open canvas), and (d) tactile Swiss/industrial craft.

| Concept | Ground & Surface | Accent Language | Assessment |
|---------|------------------|-----------------|------------|
| **A. Calibrated Optical Bench** *(Selected)* | Warm archival drafting paper `#F4F1EA`, vellum HUD chips `#FAF8F3`, screen-locked 24px/120px grid `#E6E1D6`/`#D6CFC0` | Vermilion optical sphere `#B82E22` / `#861E15`, calibrated teal portal aperture `#006E8C` / `#0086A8`, hairline solid bezel `#6B6558` | **9.52 / 10.** Huge light-vs-dark contrast against GateCraft & LogStream; desktop-locked drafting grid turns the physical gap between OS windows into a continuous optical sheet; feels like a Braun/ETH Zurich lab apparatus. |
| **B. Darkroom Laser Table** | Matte slate `#11161C` optical breadboard with M6 hole grid | Emerald laser aperture & brushed aluminum marble | Rejected (7.4 / 10): too close in luminance polarity to *Midnight Bench* and *Flight Recorder*; risks drifting toward cliché dark sci-fi UI. |
| **C. Kinetic Newsprint Poster** | Bright `#FFFFFF` high-contrast Swiss poster with bold black borders | Safety orange `#FF4500` sphere & cobalt stripes | Rejected (7.9 / 10): harsh pure white causes glare during long demos and bold poster framing competes with the portal edge glow indicator required by `SS-03`/`SS-05`. |

## Winning Execution Details — Concept A
- **Surface honesty**: Warm paper ground `#F4F1EA`, subtle crisp 1px borders (`#7A7467`), zero heavy drop-shadows, zero frosted glass blur-soup.
- **Spatial continuity**: Grid lines (`24px` minor, `120px` major) anchor to `(desktopX, desktopY)`, so Window A and a lower-offset Window B visually prove coordinate alignment even *before* the ball crosses.
- **Portal optical slit**: Active portal edges open the hairline wall strictly over `[start, end]`, adding machined end-cap brackets, vernier ticks, and restrained teal optical glow (`#0086A8` stroke/halo, `#006E8C` readable label).
- **Primary actor**: Ceramic-shaded vermilion sphere (`#B82E22` → `#861E15`) with grounded contact shadow, subtle 10-dot motion trail, and split cross-bezel `BALL_TRANSIT` preview ghost.
- **Restrained floating chrome**: Top-left identity/status chip, top-right `Spawn / Reset` + `Calibrate` + `Log` toggles (both popovers default CLOSED), quiet bottom-left interaction legend.
