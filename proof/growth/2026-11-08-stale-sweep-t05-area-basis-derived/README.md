# Stale-harness sweep: t05-area-basis (derived copy)

A DERIVED copy, not the original: ONE line: the CSV reader keeps reading the renamed `Quantity (m or m2 or ea per Unit)` column under its old key `Quantity` (one place instead of nine read sites), and a marker comment on top. `browser/diffs/t05-area-basis.mjs.diff` is the exact `diff -u` against the byte-identical copy of the original. PASSES: 20 checks at desktop and 20 at tablet, 0 browser errors, the source record clean (`browser/t05-area-basis.json`).

The original is `proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs`; its own folder is untouched.

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t05-area-basis.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
[desktop-1280x800] 20 checks passed
[tablet-834x1112] 20 checks passed
T-05 GREEN RUN PASS
```

Captures in `runs/`: 6 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
