# 05 — Developer Notes (`challenges/pixel-replay/`)

- **Visual Theme:** *Cutting-Mat Riso Atelier* — deep pine self-healing cutting mat (`#162925`, ΔE76 `13.6` vs GateCraft, `13.3` vs LogStream, `80.9` vs PortalTab), cream ink (`#F4EFE3`), risograph coral (`#FF7A63`), ochre (`#F0BE45`), framing a `#FCFBF7` archival proof sheet for the pure DOM 16×16 CSS Grid.
- **Zero Per-Cell Listeners:** Exactly 1 set of pointer listeners on `#pixel-grid` (`setPointerCapture` + `document.elementFromPoint` + `window` `pointerup`/`pointercancel`/`blur` safety net).
- **Both Optional #9 Bonuses Built:** Iterative 4-connected BFS Paint Bucket (Flood Fill) + crisp `256×256` (`16×`) nearest-neighbor PNG Export (`canvas.toBlob()`).
- **Sample Artwork Policy:** Starter "Riso Tulip" sprite loads strictly when `localStorage` status is `'empty'`; saved or cleared boards are always respected on reload.
- **Prior Challenges Untouched:** `challenges/gatecraft-lite/`, `challenges/logstream-50k/`, and `challenges/portaltab/` remain unchanged.
