# T-08 analysis: the fixes-derived journey (derived copy)

A DERIVED copy of the review-fixes journey, not the original: THREE checks changed (the CSV column read as `Quantity (m or m2 or ea per Unit)`) and a marker comment on top. `browser/diffs/t08-fixes.mjs.diff` is the exact `diff -u` against the original. It PASSES: carried 11, budget 6 and clipfail 5 checks at desktop and at tablet.

The original is `proof/growth/2026-10-28-t08-fixes/browser/t08-fixes.mjs`; its own folder is untouched.

Run on 2026-11-08 on the wave 106 tip e808f50e0, one browser job at a time on my dev server (port 8127): `node browser/t08-fixes.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-t08-analysis/`). Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (the lines about corners pending are left out):

```
[desktop-1280x800] carried: 11 checks passed
[desktop-1280x800] budget: 6 checks passed
[desktop-1280x800] clipfail: 5 checks passed
[tablet-834x1112] carried: 11 checks passed
[tablet-834x1112] budget: 6 checks passed
[tablet-834x1112] clipfail: 5 checks passed
T-08 FIXES GREEN RUN PASS
exit 0
```

Captures in `runs/` (6 PNG; filed in the screenshot library under T/T-08, the failing runs' screenshots as red).

What the journey asserts, what drifted and what is short for the row: `../2026-11-08-t08-analysis/README.md`.
