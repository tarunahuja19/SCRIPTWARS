# 05 — Developer Notes (`challenges/cadence-lock/`)

- **Visual Theme:** *Swiss Chronograph Vault* — midnight horology navy (`#192338`, ΔE76 `16.8` vs GateCraft, `18.6` vs LogStream, `83.6` vs PortalTab, `19.2` vs PixelReplay), slate dial cards (`#222F4A`), brushed brass accent (`#E6BE73`), emerald unlock (`#4DD6A5`), coral-red denial (`#FF827A`).
- **Both Optional Bonuses Shipped:** `#9` Strict ms vs. Normalized Rhythm Mode (live re-score toggle) and `#10` Last-5 Attempt History persisted in `localStorage`.
- **Zero `Date.now()` for Timing:** All inter-key intervals come strictly from `performance.now()`; `Date` is used solely for ISO timestamps/display clocks in Attempt History metadata.
- **Polish Applied:** Set `.card-head` `min-height: 28px` and compacted `Clear` button to `28px` so telemetry header baselines align cleanly; widened `.cadence-row` ms readout column to `132px`.
- **Prior Challenges Untouched:** `gatecraft-lite/`, `logstream-50k/`, `portaltab/`, and `pixel-replay/` remain unchanged.
