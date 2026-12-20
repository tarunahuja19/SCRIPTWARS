# Deployment Guide — CadenceLock

CadenceLock is a pure static site (zero build step, zero external dependencies). Deploy `challenges/cadence-lock/08-submission/site/` directly.

## Option 1 — Vercel (GitHub Integration)
1. Open https://vercel.com/new and import `tarunahuja19/SCRIPTWARS`.
2. Name the project `cadence-lock` and click **Deploy** once (leave Root Directory `./` initially).
3. In **Settings → Environments → Production → Branch Tracking**, switch to **`task-01-cadence-lock`** and click **Save**.
4. In **Settings → General → Root Directory**, set **`challenges/cadence-lock/08-submission/site`** (Framework Preset `Other`, Build Command empty, Output Directory empty) and click **Save**.
5. Redeploy from **Deployments** on `task-01-cadence-lock`.

## Option 2 — Vercel CLI
```powershell
vercel login
vercel deploy challenges\cadence-lock\08-submission\site --prod
```

## Option 3 — Netlify Drop
Drag `challenges/cadence-lock/08-submission/site/` straight onto https://app.netlify.com/drop.

## Option 4 — GitHub Pages
Publish `challenges/cadence-lock/08-submission/site/` from your Pages branch or action.

*(No live URL is fabricated here — publish with your hosting account.)*
