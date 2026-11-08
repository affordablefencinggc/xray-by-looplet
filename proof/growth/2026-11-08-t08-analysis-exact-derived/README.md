# T-08 analysis: the exact-derived journey (derived copy)

A DERIVED copy of the exact-overlap journey, not the original: ONE line changed (the CSV column read as `Quantity (m or m2 or ea per Unit)`) and a marker comment on top. `browser/diffs/t08-exact-overlap.mjs.diff` is the exact `diff -u` against the original. It PASSES: 20 checks at desktop and 20 at tablet.

The original is `proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs`; its own folder is untouched.

Run on 2026-11-08 on the wave 106 tip e808f50e0, one browser job at a time on my dev server (port 8127): `node browser/t08-exact-overlap.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-t08-analysis/`). Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (the lines about corners pending are left out):

```
[desktop-1280x800] 20 checks passed
[tablet-834x1112] 20 checks passed
T-08 GREEN RUN PASS
exit 0
```

Captures in `runs/` (6 PNG; filed in the screenshot library under T/T-08, the failing runs' screenshots as red).

What the journey asserts, what drifted and what is short for the row: `../2026-11-08-t08-analysis/README.md`.
