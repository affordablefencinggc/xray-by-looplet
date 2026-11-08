# T-08 analysis: the fixes journey (original, run unchanged)

The ORIGINAL journey, run unchanged. It FAILS at its first CSV check in the scenario `carried`, for the same reason as the exact-overlap journey (the `Quantity` column is now named `Quantity (m or m2 or ea per Unit)`; the row it printed reads Quantity 50.132, held 0, excluded 0). It stops at its first failing check, at desktop. `runs/desktop-1280x800/failure-carried.png` is the screenshot it took when it stopped; it is copied to `runs-red/` as well so that the screenshot library files it as red.

`browser/t08-fixes.mjs` is a **byte-identical copy** of `proof/growth/2026-10-28-t08-fixes/browser/t08-fixes.mjs` (SHA-256 starts 6b24a23f5dd2). NOTHING was edited.

Run on 2026-11-08 on the wave 105 tip 213239c91, one browser job at a time on my dev server (port 8127): `node browser/t08-fixes.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-t08-analysis/`). Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (the lines about corners pending are left out):

```
both areas are in the item total (the screen's summary CSV), none held, none excluded: {"Drawing":"Synthetic-T08-Room.pdf","Item":"Slabs","Measures":"area","Unit":"m2","Sheet":"all","Measurements":"2","Quantity (m or m2 or ea per 
T-08 FIXES GREEN RUN FAIL
exit 1
```

Captures in `runs/` (1 PNG; filed in the screenshot library under T/T-08, the failing runs' screenshots as red).

What the journey asserts, what drifted and what is short for the row: `../2026-11-08-t08-analysis/README.md`.
