# 02 — Research Findings (`RES-01..RES-05`)

- **`RES-01` — Awwwards Horology & Minimal Security References:**
  - *The Watch* (60fps, SOTD Aug 17, 2026), *Atom Watch* (Uprock, HM Sep 21, 2025 — Swiss minimalist typography), *The Horological Smartwatch* (coqtail, SOTD Dec 11, 2016), *Prime Security* (HM Jul 2026 — crisp developer-first security layout), *Safe Security* (HM).
  - Grounding redirect URLs from `search_web`:
    - `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE-ADoD_InGD4ec7E0VTCGvGYN1uIIgO9d9puT7-JwC5G9HiKrtBSBYdJ1AM3dhaboRy_BjQEYozFaq9DvCY78wjGM8DhlvByFPXswZeh8b0XFva2iwXLxKlVC9srek`
    - `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF9dxohOBK_V5sm3Au25Poh-y-1J4GtVNQmFBMXVME3ucvOJhEerw642oiFTSddEkA5SIsAY_l2LN5x-IK41t0ho-SK9PFn_qdOiUXLgsquTyF7eXy7NsXqTt0afU-9wA==`
    - `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHbSPtx-H55HaN9SrFmIpv4-IeMO67K7tfMrzCIRfqQ4ETCCeBUrnYAI-S_JaPYyU6OxStEO_L7rJxwhYGy65dquRF2_L6s-Z4mRvFCaKSf3IXPCI0GgW2HjwMKtIaUkdZG1A==`
- **`RES-02` — Distinct Palette vs. Prior 4 Builds:**
  - Swiss Horology Navy & Brushed Brass (`#192338` chassis, `#222F4A` dial card, `#121A2B` recess, `#7486A8` borders, `#F3F5FA` primary ink, `#B5C2D9` muted ink, `#E6BE73` brushed brass accent, `#4DD6A5` unlocked emerald, `#FF827A` denied crimson).
  - Verified `ΔE76`: `16.8` vs GateCraft, `18.6` vs LogStream, `83.6` vs PortalTab, `19.2` vs PixelReplay; WCAG 2.1 AA text `5.55–15.93:1`, borders `3.63–4.73:1`.
- **`RES-03` — Input Hygiene & Monotonic Timing (`MDN`):**
  - Capture `performance.now()` on `keydown` only for single printable characters (`event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat && !event.isComposing`). Block `paste`, `drop`, and `beforeinput` (`insertFromPaste` / `insertFromDrop`).
  - Sources: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGyWOHtHjoVkyGqHBGumRMAWdcZFMFInWlTOj5tiBsQuzlKJr8dZBAJtt1XrCLG_MRwKZ57aYu7s1dpyYE9TzzgqIHjtmGveTothn71FSdCPiJUp4-dl3hyYqvqbGnlEzMTKoD9dTAy313uY5roewikVUGLCw==`, `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFlTX8vMzBfobM1Scd6bah29mY2F7r1IoVcqTXHRfn64xxvpjybg6HUh-MHr-WTItaK_3W2PTp2oQfsSVohYca3zhp_OrhRONCuguU0dV0KuV7N57kQkyGLbSfau3R9GMd875uLce2QXhzs_zwaRrb2woJuZh_iOivv5qo=`, `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF6rEnFOuwqiFqw4PLb54F-TGE36fJ1-kXceZaTXGQQwWA3Ew3i-TMdYCyIMex8IgJZZHhwMw9YNct7UAXmH8RupcrhOwO1jRf2QlNQlXoV7C4lViej9wuO2-3ZDP61-64j1gBMpyuYMNoU1RQvLuu4VmEQTsukE0qXhFRiQ==`.
- **`RES-04` — Deterministic Dual-Mode Keystroke Scoring:**
  - `strict` mode compares raw inter-key ms (`relErr = |act - exp| / max(exp, 1)`); `normalized` mode divides each interval vector by its total duration (`sum`) to capture relative rhythm independent of overall typing speed.
  - Pair score: `max(0, 1 - relErr) * 100`. Pass threshold: `100 - tolerancePct`. Transparent formula answers Q02 to exact decimal precision (`200ms` vs `300ms` → `50.0%`).
- **`RES-05` — Safe Persistence & Accessibility:**
  - `localStorage` keys `cadencelock.v1.profile` and `cadencelock.v1.history` (strict schema checks + `QuotaExceededError`/`SecurityError` fallbacks). Semantic `<main>`, `<section>`, `<form>`, `<output>`, `aria-live`, visible focus rings, `prefers-reduced-motion`, zero external fonts/CDNs.
