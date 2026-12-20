# Extracted Brief — TASK_01: CADENCE_LOCK.JS

## SS-01 — `TASK_01 — CADENCE_LOCK.JS`
- Difficulty: `EASY` | Points: `100 POINTS` | Tags: `HTML`, `CSS`, `JAVASCRIPT`, `PERFORMANCE API`
- Headline: `CADENCELOCK (LITE) — KEYSTROKE RHYTHM AUTHENTICATOR`
- Summary: "Build a biometric-style keystroke dynamics authenticator in Vanilla JavaScript that verifies users not just by what passphrase they type, but by the exact timing rhythm between their keystrokes."

## SS-02 — `01_GOALS.TXT`
- Understand high-resolution browser timing using `performance.now()` instead of coarse wall-clock timestamps.
- Practice keyboard event handling, including edge cases like `event.repeat`, Backspace corrections, and clipboard paste blocking.
- Learn array processing and simple similarity scoring in pure JavaScript.
- Build real-time visual feedback synced to user input state.

## SS-03 — `02_REQUIREMENTS.TXT`
- **Enrollment Mode:** User enters a passphrase (e.g., `"script wars 2026"`) 3 consecutive times to compute an average inter-key latency profile saved in `localStorage`.
- **Unlock / Verification Mode:** Compares a live typing attempt against the stored rhythm profile and grants or denies access based on a configurable tolerance slider.
- **Live Visual Cadence Bar:** Displays expected vs. actual timing intervals for each character.
- **Strict Input Hygiene:** Block copy-paste into the input field, ignore held-down key repeats (`event.repeat`), and cleanly pop/reset timing entries when Backspace is pressed.

## SS-04 — `03_TECHNICAL_DETAILS.MD`
- Pure Vanilla HTML, CSS, JS. Use `performance.now()` (not `Date.now()`).
- Starter snippet: `getIntervals(timestamps)` computing `timestamps[i] - timestamps[i - 1]`.
- No external JS frameworks or biometric/math libraries. Clean event state management and deterministic scoring.

## SS-05 — `04_TECH_STACK.TXT`
- HTML5: Semantic structure using `<main>`, `<section>`, `<form>`, and `<output>`.
- CSS3: Custom properties for dynamic match/mismatch states and smooth progress bar transitions.
- JavaScript (ES6+): Keyboard Events (`keydown`, `paste`), High Resolution Time API (`performance.now()`), and `localStorage`.

## SS-06 — `05_README_QUESTIONS.MD`
- Screenshots or short screen recording in `README.md`, plus answers referencing actual functions & code:
  - **QUESTION 01:** "If I type 5 letters, hit Backspace twice, and then hold Shift for a capital letter, how does your keydown handler keep the timestamps synced with the actual text? Show me where you handle that in your code."
  - **QUESTION 02:** "Open your scoring function. If the saved gap between two keys is 200ms and I type it in 300ms, what exact score does your code give me, and what changes when I drag the tolerance slider?"

## SS-07 — `USER_STORIES.CHK` (`0/12 DONE`, items 1–10)
1. Enroll custom passphrase across 3 successful repetitions and persist rhythm profile in `localStorage`.
2. Capture inter-keystroke latencies using `performance.now()` while ignoring `event.repeat` events.
3. Block pasting into both enrollment and verification inputs.
4. Handle Backspace and clearing the input without corrupting the timestamp array or causing off-by-one errors.
5. Provide a configurable tolerance/threshold slider that updates verification strictness.
6. Display a visual cadence comparison (expected vs. actual beat bars) after or during each attempt.
7. Display clear, accessible unlocked/denied feedback with a numeric similarity percentage.
8. Ensure the layout is responsive and keyboard-accessible across desktop screen sizes.
9. (Optional) Toggle between Normalized Rhythm Mode (relative speed) and Strict Millisecond Mode.
10. (Optional) "Attempt History" log showing the last 5 unlock attempts and their rhythm match scores.

## SS-08 — `USER_STORIES.CHK` (items 11–12)
11. Validate the HTML, CSS, and JS code with zero console errors.
12. Document how your similarity algorithm works, include screenshots or a short screen recording in the README, and deploy the live site.
