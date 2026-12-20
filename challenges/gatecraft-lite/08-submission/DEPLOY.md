# Deployment Guide — GateCraft (Lite)

The staged static site in [`site/`](site/) is an exact, byte-identical mirror of `challenges/gatecraft-lite/src/` with **zero build step**, **zero `node_modules`**, **zero CDNs**, and **zero secrets**.

> **Important:** Live external deployment requires your hosting account authentication. **No live URL is fabricated here** — follow any one option below to publish in under 2 minutes.

---

## Option 1 — GitHub Pages (Recommended)

### A. Publish from a standalone repository
```powershell
cd "c:\Users\TARUN\OneDrive\Desktop\SCRIPTWARS\challenges\gatecraft-lite\08-submission\site"
git init
git add .
git commit -m "Deploy GateCraft (Lite) digital logic simulator"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
git push -u origin main
```
1. Open the repository on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **Deploy from a branch**.
3. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
4. Wait ~60 seconds. Your live URL will appear at `https://<YOUR-USERNAME>.github.io/<YOUR-REPO>/`.

### B. Publish from an existing monorepo (`docs/` folder)
Copy the contents of `08-submission/site/` into your repo's `docs/` folder, commit & push, then set **Settings → Pages → Branch: `main` / `/docs`**.

---

## Option 2 — Netlify Drag-and-Drop (Fastest, No Git Required)

1. Go to [https://app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop the **`08-submission/site`** folder directly into the browser window.
3. Wait ~10 seconds for upload and publish. Netlify assigns a live HTTPS URL (editable under **Site configuration → Change site name**).

### Or via Netlify Git CI
- **Base directory:** `challenges/gatecraft-lite/08-submission/site`
- **Build command:** *(leave empty)*
- **Publish directory:** `.`

---

## Option 3 — Vercel

### Via Vercel CLI
```powershell
npx vercel "c:\Users\TARUN\OneDrive\Desktop\SCRIPTWARS\challenges\gatecraft-lite\08-submission\site" --prod
```
Accept the defaults (no framework, no build command, output directory `.`).

### Via Vercel Dashboard (Git import)
1. Click **Add New → Project** and import your Git repository.
2. Set **Root Directory** to `challenges/gatecraft-lite/08-submission/site`.
3. Set **Framework Preset** to **Other**.
4. Leave **Build Command** empty and **Output Directory** as `.`.
5. Click **Deploy**.

---

## Post-Deploy Smoke Check
1. Open the live HTTPS URL in an incognito tab.
2. Confirm the default `SR-Latch` (`R=0, S=0, Q=0, Q̄=1`) renders cleanly with **0 console errors** in DevTools.
3. Click **`Half Adder`** → **`Ring Osc`** → **`Timing`** → **`Play`**, verify `OSC` chip and live dual-color waveforms.
4. Click **`Export`**, verify a `.json` file downloads, click **`Clear`**, then **`Import`** that file back cleanly.
5. Refresh the page and confirm `localStorage` restores the saved circuit.
