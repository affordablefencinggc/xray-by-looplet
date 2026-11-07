# T-05 analysis: t05-basis-on-screen (run unchanged)

PASS: 15 checks at each size. It checks that the Takeoff items list prints each area's basis under its quantity ('Plan area', 'Sloped roof surface at 22.5 deg pitch', 'Roof surface not established: the plan area is not the quantity'), and an item that adds plan areas and sloped surfaces is flagged with both figures.

`browser/t05-basis-on-screen.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-t05-t08-basis/browser/t05-basis-on-screen.mjs` (SHA-256 starts 3cbf56260ead, checked with `cmp`), which is itself byte-identical to the harness in `proof/growth/2026-10-30-t05-t08-boundaries/browser/`, so this one run covers that older package's journey too. NOTHING was edited. Its fixtures and helpers are read from their own packages by relative or repo path.

Before blaming or trusting it I looked for the two things that made older journeys stale on 2026-10-29: this journey reads no takeoff CSV `Quantity` column (U-11 renamed them) and no item-table first input (T-14 put a Choose check box there); the one check box it uses is the area editor's "I checked the pitch and rise direction" box where it applies. So it was never exposed to either, and it passes as written.

Run on 2026-11-08 on the integration tip ac3cf07b2 (wave 109), one browser job at a time on my dev server (port 8127): `node browser/t05-basis-on-screen.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-t05-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
[desktop-1280x800] 15 checks passed
[tablet-834x1112] 15 checks passed
T-05 GREEN RUN PASS
```

Captures in `runs/`: 8 PNG (also the CSV and XLSX files the journey downloaded, where it downloads any). What the journeys prove, what they leave short and the verdict: `../2026-11-08-t05-analysis/README.md`.
