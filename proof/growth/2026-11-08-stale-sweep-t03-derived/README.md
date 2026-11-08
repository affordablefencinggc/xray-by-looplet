# Stale-harness sweep: t03-sheet-set-totals (derived copy)

A DERIVED copy, not the original: TWO lines, taken character for character from its wave 32 re-proof copy (`2026-10-30-wave32-reprove-T-03`): `itemTotals` skips the Choose check box (T-14) and `csvQty` reads the renamed column (U-11), and a marker comment on top. `browser/diffs/t03-sheet-set-totals.mjs.diff` is the exact `diff -u` against the byte-identical copy of the original. PASSES at desktop and tablet (`T-03 acceptance passed`), 0 browser errors, source clean.

The original is `proof/growth/2026-10-22-t03-sheet-set-totals/browser/t03-sheet-set-totals.mjs`; its own folder is untouched. The `fixture/` folder is a byte-identical copy of the original's.

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t03-sheet-set-totals.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
T-03 acceptance passed at desktop-1280x800 and tablet-834x1112.
```

Captures in `runs/`: 10 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
