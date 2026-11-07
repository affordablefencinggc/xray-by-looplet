# T-08 analysis: the exact journey (original, run unchanged)

The ORIGINAL journey, run unchanged. It FAILS: since commit e00609835 (2026-10-29, U-11) the summary CSV's quantity columns carry the unit in their header (`Quantity (m or m2 or ea per Unit)`), and this journey reads the column as `Quantity`. The CSV's numbers are right (100.822 counted, 4 held, 0 excluded). The journey stops at its first failing check, at desktop, so the tablet run did not happen. `runs/desktop-1280x800/failure.png` is the screenshot it took when it stopped (the Takeoff review list, intact); it is copied to `runs-red/` as well so that the screenshot library files it as red.

`browser/t08-exact-overlap.mjs` is a **byte-identical copy** of `proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs` (SHA-256 starts a8574a99f2d4). NOTHING was edited.

Run on 2026-11-08 on the wave 105 tip 213239c91, one browser job at a time on my dev server (port 8127): `node browser/t08-exact-overlap.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-t08-analysis/`). Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (the lines about corners pending are left out):

```
the summary counts only the two areas that are not held, the deduction taken out of Slab 5: csv NaN expected 100.822
T-08 GREEN RUN FAIL
exit 1
```

Captures in `runs/` (1 PNG; filed in the screenshot library under T/T-08, the failing runs' screenshots as red).

What the journey asserts, what drifted and what is short for the row: `../2026-11-08-t08-analysis/README.md`.
