# Stale-harness sweep: t08-area-duplicates (derived copy)

A DERIVED copy, not the original: ONE line: the summary CSV reader (two column names now carry their unit: Quantity and OverlapExcludedQuantity), and a marker comment on top. `browser/diffs/t08-area-duplicates.mjs.diff` is the exact `diff -u` against the byte-identical copy of the original. PASSES at desktop and tablet.

The original is `proof/growth/2026-10-22-t08-area-duplicates/browser/t08-area-duplicates.mjs`; its own folder is untouched. The `fixture/` folder is a byte-identical copy of the original's.

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t08-area-duplicates.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
T-08 area-duplicate acceptance passed at desktop-1280x800 and tablet-834x1112.
```

Captures in `runs/`: 8 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
