# Deployment Guide — LOGSTREAM 50K

`08-submission/site/` is a byte-for-byte SHA-256 mirror of `src/`. It is 100% static Vanilla HTML/CSS/JS with zero build step, zero npm dependencies, and zero external CDN requests.

> **Live URL Status:** Not deployed yet. No live URL has been fabricated or pushed in this workspace.

## Option 1: GitHub Pages
1. Copy or publish `challenges/logstream-50k/08-submission/site/` to a dedicated repository branch (e.g., `gh-pages` or `docs/`).
2. In **Settings → Pages**, set **Source** to **Deploy from a branch**, pick the branch/folder containing `index.html`, and click **Save**.
3. Open the generated `https://<username>.github.io/<repo>/` URL once Pages finishes publishing.

## Option 2: Netlify Drop
1. Open `https://app.netlify.com/drop` in a browser.
2. Drag and drop the **`08-submission/site/`** folder directly into the upload area (no build command or publish config needed).
3. Wait for the static deploy to finish and copy the assigned URL.

## Option 3: Vercel (Static Deploy)
1. Run `npx vercel challenges/logstream-50k/08-submission/site --prod` (or import the repository in Vercel with **Framework Preset:** `Other`, **Root Directory:** `challenges/logstream-50k/08-submission/site`, **Build Command:** empty, **Output Directory:** `.`).
2. Confirm the assigned deployment URL loads `index.html`.

## Post-Deploy Smoke Check
1. Open DevTools **Console** and confirm `0` errors and `0` failed network requests.
2. Run `document.querySelectorAll('.log-row').length` and confirm `60` (strictly `<= 60` at all zoom levels and scroll positions).
3. Scroll up with the wheel or scrollbar, verify `DETACHED` and `Jump to Latest (+N)` appear, click a `.log-row` while `LIVE` and confirm auto-scroll does **not** pause, and test Regex toggle with `(\x61|a)+$` to confirm the inline `role="alert"` banner renders instantaneously.
