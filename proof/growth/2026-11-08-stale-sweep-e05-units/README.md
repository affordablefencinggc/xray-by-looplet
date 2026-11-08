# Stale-harness sweep: e05-unit-pack-normalization (original, run unchanged)

PASSES at desktop and tablet, unchanged. It reads the priced-worksheet CSV and the pack arithmetic, not the takeoff summary CSV, so the U-11 column rename never touched it. It reads its supplier fixture from the original package by repo path.

`browser/e05-unit-pack-normalization.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-e05-unit-pack-normalization/browser/e05-unit-pack-normalization.mjs` (SHA-256 starts aa3c69c77ddc, checked with `cmp`). NOTHING was edited. Register row: E-05 (TICKED); also named in the T-08 text.

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/e05-unit-pack-normalization.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
[desktop-1280x800] rail 16 m, sheets 13 ea -> 3 packs; errors=0
[tablet-834x1112] rail 16 m, sheets 13 ea -> 3 packs; errors=0
E-05 PASS: dimensional basis, pack contents, round-up, reload and CSV at both viewports; 6 captures written for inspection
```

Captures in `runs/`: 6 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
