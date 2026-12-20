# Submission Checklist — TASK_03: PORTAL_TAB.JS (`SS-01..SS-08`)

- [x] **`SS-01` (`TASK_03 — PORTAL_TAB.JS`):** 200-pt cross-window Vanilla JS physics handoff sandbox (CP1 100 pts + CP2 100 pts).
- [x] **`SS-02` (`01_GOALS.TXT`):** `BroadcastChannel`, viewport vs desktop coordinates (`screenX`, `screenY`, `innerWidth`, `innerHeight`), `rAF` + clamped delta time, heartbeat cleanup.
- [x] **`SS-03` (`02_REQUIREMENTS.TXT`):** Canvas ball wall bounces, click-and-flick + slingshot launch, auto-discovery HUD, side-by-side transfer preserving y/velocity/angle, glowing active edges, `< 2s` heartbeat timeout revert (`1750ms`).
- [x] **`SS-04` (`03_TECHNICAL_DETAILS.MD`):** Pure Vanilla HTML/CSS/JS, zero physics engines/frameworks, `BroadcastChannel('portaltab-sync')`, `getWindowBounds` with bounded chrome offsets.
- [x] **`SS-05` (`04_TECH_STACK.TXT`):** `<canvas>` + compact HUD, full-viewport zero-overflow CSS with active edge glow, ES6+, `rAF`, Window geometry APIs, `crypto.randomUUID()` (with `getRandomValues` fallback).
- [x] **`SS-06` (`05_README_QUESTIONS.MD`):** `src/README.md` embeds 4 real screenshots and answers **Q01** (exact `HANDOFF` payload + lower Window B `y` alignment) and **Q02** (exact crossing frame + atomic duplicate prevention) referencing actual code.
- [x] **`SS-07` (`USER_STORIES.CHK` #1–10):** Core items 1–8 + item 10 complete, plus **both** optional item-9 bonuses (**vertical top/bottom handoff** and **3+ window mesh**).
- [x] **`SS-08` (`USER_STORIES.CHK` #11):** 2-window setup instructions, 4 screenshots in `README.md`, clean deploy-ready mirror in `08-submission/site/` (`13/13` SHA-256 identical) + `DEPLOY.md`.
- [ ] **Manual User Action:** Push branch `task-03-portaltab` (when ready) and deploy `08-submission/site/` to obtain your live HTTPS URL.
