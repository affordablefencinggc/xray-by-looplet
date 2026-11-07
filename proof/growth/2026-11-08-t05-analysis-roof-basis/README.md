# T-05 analysis: t05-roof-basis (run unchanged)

PASS at both sizes (the architect's roof line reads sloped 73.938 m2 as the quantity, projected 68.31 m2, ratio 1.0824, pitch 22.5 deg; a flat roof reads sloped 68.31 = projected 68.31). It checks that the architect's Assembly breakdown roof line states both areas and which one is the quantity; a flat roof's two areas are equal.

`browser/t05-roof-basis.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-t05-t08-basis/browser/t05-roof-basis.mjs` (SHA-256 starts f05b92c2b659, checked with `cmp`), which is itself byte-identical to the harness in `proof/growth/2026-10-22-t05-roof-basis/browser/`, so this one run covers that older package's journey too. NOTHING was edited. Its fixtures and helpers are read from their own packages by relative or repo path.

Before blaming or trusting it I looked for the two things that made older journeys stale on 2026-10-29: this journey reads no takeoff CSV `Quantity` column (U-11 renamed them) and no item-table first input (T-14 put a Choose check box there); the one check box it uses is the area editor's "I checked the pitch and rise direction" box where it applies. So it was never exposed to either, and it passes as written.

Run on 2026-11-08 on the integration tip ac3cf07b2 (wave 109), one browser job at a time on my dev server (port 8127): `node browser/t05-roof-basis.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-t05-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
[desktop-1280x800] {"roof line":"sloped 73.938 m2 (quantity), projected 68.31 m2, ratio 1.0824, pitch 22.5 deg","flat roof":"sloped 68.31 = projected 68.31"}
[tablet-834x1112] {"roof line":"sloped 73.938 m2 (quantity), projected 68.31 m2, ratio 1.0824, pitch 22.5 deg","flat roof":"sloped 68.31 = projected 68.31"}
T-05 PASS
```

Captures in `runs/`: 4 PNG (also the CSV and XLSX files the journey downloaded, where it downloads any). What the journeys prove, what they leave short and the verdict: `../2026-11-08-t05-analysis/README.md`.
