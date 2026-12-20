# 01 — Initial Plan (Phase 1)

- **Objective:** Build **PixelReplay** (`TASK_02`, 100 pts) inside `challenges/pixel-replay/` using pure Vanilla HTML/CSS/ES6+, zero external deps, and a fresh printmaking cutting-mat atelier UI distinct from GateCraft, LogStream, and PortalTab.
- **Screenshot Routing:** Matches `inputs/screenshot-manifest.md` (`SS-01..SS-07`).
- **Research Queries Executed:**
  1. Awwwards pixel art, risograph, ceramic & craft studio minimalist portfolios (`1 bit Pixel Art Dev Portfolio`, `Claude on Mars`, `Con.Creta Ceramics`, `Palet / Bespoke Ceramic Tiles`, `Arcade by Griflan`).
  2. MDN Pointer Events (`setPointerCapture` + `document.elementFromPoint` + `touch-action: none`) for delegated CSS Grid drag-painting.
  3. MDN `HTMLCanvasElement.toBlob()` + `imageSmoothingEnabled = false` for lossless crisp nearest-neighbor PNG export.
- **Key Risks & Non-Negotiables:** Zero 256-cell event listeners (strictly delegated parent listeners); `pointerup`/`pointercancel` outside grid must close stroke cleanly; same-cell revisit during a drag must preserve initial `before` color; speed change / Clear Board during active Replay must never leak timers or corrupt `undoStack`; `localStorage` errors (`SecurityError`/`QuotaExceededError`/corrupt JSON) handled cleanly with zero console errors.
