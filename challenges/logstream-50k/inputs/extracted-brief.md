# Extracted Brief — TASK_04: LOGSTREAM_50K.JS

Verbatim transcription compiled from `SS-01` through `SS-08` (see [screenshot-manifest.md](file:///c:/Users/TARUN/OneDrive/Desktop/SCRIPTWARS/challenges/logstream-50k/inputs/screenshot-manifest.md)).

## SS-01 — `media_1797773066813_b20b8535.png` (`TASK_04 — LOGSTREAM_50K.JS`)
- Badge: `MODERATE`
- Tags: `HTML`, `CSS`, `JAVASCRIPT`, `VIRTUALIZATION`, `PERFORMANCE`
- Points: `200 POINTS (CHECKPOINT 1: 100 PTS • CHECKPOINT 2: 100 PTS)`
- Headline: `LOGSTREAM 50K (LITE) — ZERO-JANK VIRTUALIZED TERMINAL`
- Summary: "Build a high-performance browser log inspector capable of rendering 50,000 initial server logs plus 25 live streaming logs per second smoothly—without ever exceeding 60 log DOM nodes."
- Checkpoints:
  - `Checkpoint 1: 100 PTS — Virtualized List & Hard DOM Cap`
  - `Checkpoint 2: 100 PTS — Sticky Auto-Scroll, Filtering & Jump-to-Match`

## SS-02 — `media_1797773081520_63b829c9.png` (`01_GOALS.TXT`)
- Understand why large DOM trees freeze browsers and how windowed virtualization solves it
- Implement scroll-offset math and spacer containers in Vanilla JavaScript
- Build fast live filtering, keyword search, and jump-to-match navigation over large arrays
- Prevent XSS and layout thrashing when rendering streaming data

## SS-03 — `media_1797773095180_404dc6eb.png` (`02_REQUIREMENTS.TXT`)
- Connect to starter `generator.js` log stream *(note: none provided in workspace — build clean swappable `src/generator.js`)*
- **CP1 (100 PTS):**
  - Load 50,000 initial logs and stream 25 new logs/second smoothly
  - Strictly guarantee `document.querySelectorAll('.log-row').length <= 60` at all times
  - Pause/Resume stream toggle
  - Live stats bar: Total Logs, Filtered Count, Active DOM Nodes
- **CP2 (100 PTS):**
  - Auto-scroll smoothly when pinned to the bottom
  - Pause auto-scroll immediately when user scrolls upward (showing a "Jump to Latest" button)
  - Filter by log level (`INFO`, `WARN`, `ERROR`, `DEBUG`)
  - Support keyword search with Next / Previous Match buttons that scroll the virtual viewport directly to the matching log row

## SS-04 — `media_1797773108751_78e1b65c.png` (`03_TECHNICAL_DETAILS.MD`)
- Pure Vanilla HTML, CSS, JS — no React, TanStack Virtual, or external UI libraries
- Calculate visible start/end indices from `scrollTop` and position only visible slice inside a full-height spacer container
- Starter pattern: `getVisibleRange(scrollTop, viewportHeight, rowHeight, totalCount, overscan = 5)`
- Use `textContent` or safe DOM fragment creation to avoid XSS vulnerabilities and unnecessary layout thrashing

## SS-05 — `media_1797773124416_900fe5c1.png` (`04_TECH_STACK.TXT`)
- HTML5 semantic terminal dashboard + strict `.log-row` class contract on rendered rows
- CSS3 monospace typography, fixed row height for predictable scroll math, and `will-change: transform`
- ES6+ virtualized scroll math, `requestAnimationFrame` batching, and Array filtering/indexing

## SS-06 — `media_1797773137611_55fb965c.png` (`05_README_QUESTIONS.MD`)
- Include screenshots or short screen recording in `README.md`
- Answer referencing actual functions & code:
  - **QUESTION 01:** "Show me how you update .log-row elements on scroll. Are you reusing a fixed pool of nodes or re-rendering the visible slice, and how do you guarantee it never goes above 60 nodes even if I zoom out?"
  - **QUESTION 02:** "While 25 new logs are coming in every second, how does your code know the difference between me scrolling up and your own auto-scroll? Also, how does 'Next Match' figure out the exact scrollTop when a level filter is turned on?"

## SS-07 — `media_1797773151506_e24787c7.png` (`USER_STORIES.CHK`, `0/11 DONE`, items 1–9)
1. 50,000 initial + 25/s without freezing UI
2. `document.querySelectorAll('.log-row').length <= 60` during load/scroll/filter
3. Smooth virtual scrolling with accurate scrollbar height and zero overlap/drift
4. Sticky auto-scroll pausing immediately on scroll up + "Jump to Latest" button
5. Filter by `INFO`, `WARN`, `ERROR`, `DEBUG` against historical + incoming logs
6. Live keyword search with match count + highlighted matches
7. Next/Previous Match navigation jumping virtual viewport directly to matching line
8. Live stats (Total Logs, Filtered Count, Rendered DOM Nodes) + Pause/Resume button
9. (Optional) Regex search support (with invalid-regex error handling) or live Canvas error-rate sparkline

## SS-08 — `media_1797773164375_75188f38.png` (`USER_STORIES.CHK`, items 10–11)
10. Zero console errors and clean memory management during extended streaming
11. Document virtualization approach, include screenshots or short screen recording in README, and deploy the live site

## Additional User Constraints
- Non-AI-slop frontend inspired by curated Awwwards references (no gradients, purple glow, glassmorphism, drop shadows, or emoji icons).
- Route screenshots to each agent according to its work.
- Build strictly inside `challenges/logstream-50k/`. Do NOT touch `challenges/gatecraft-lite/` and do NOT switch or push git branches.
- Local runtime: `node v22.18.0`, `git 2.50.1.windows.1`; `python`/`python3`/`py` are blocked WindowsApps aliases.
