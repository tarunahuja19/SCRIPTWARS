# Deployment Guide — PortalTab

PortalTab is a pure static site (zero build step, zero external dependencies). Deploy the `challenges/portaltab/08-submission/site/` folder directly.

## Option 1 — Vercel (GitHub Integration)
1. Open https://vercel.com/new and import `tarunahuja19/SCRIPTWARS`.
2. Name the project `portaltab` and click **Deploy** once (leave Root Directory `./` initially if your repo default branch is not `task-03-portaltab`).
3. In **Settings → Environments → Production → Branch Tracking**, switch to **`task-03-portaltab`** and click **Save**.
4. In **Settings → General → Root Directory**, set **`challenges/portaltab/08-submission/site`** (leave Framework Preset `Other`, Build Command empty, Output Directory empty) and click **Save**.
5. Trigger a redeploy from **Deployments** on `task-03-portaltab`.

## Option 2 — Vercel CLI
```powershell
vercel login
vercel deploy challenges\portaltab\08-submission\site --prod
```

## Option 3 — Netlify Drop
Drag the `challenges/portaltab/08-submission/site/` folder straight onto https://app.netlify.com/drop.

## Option 4 — GitHub Pages
Serve `challenges/portaltab/08-submission/site/` from your Pages branch/action.

## Post-Deploy Smoke Check
Open the live HTTPS URL in **two separate browser windows** placed side-by-side, verify both switch from `SOLO` to `1 PEER`, flick the sphere across the glowing teal portal edge, then close one window and confirm the edge reverts to a solid wall within `< 2s`. *(No live URL is fabricated here — publish with your hosting account.)*
