# T-05 analysis: tabular (run unchanged)

PASS: 2 runs, 16 checks, 4 captures. It checks that the I-09 tabular exports guard: the quantities and the opening schedule CSV and XLSX buttons (a ticked row's journey whose package also exercises the Design quantities export).

`browser/tabular.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-t05-t08-basis/browser/tabular.mjs` (SHA-256 starts d348243d3e82, checked with `cmp`). NOTHING was edited. Its fixtures and helpers are read from their own packages by relative or repo path.

Before blaming or trusting it I looked for the two things that made older journeys stale on 2026-10-29: this journey reads no takeoff CSV `Quantity` column (U-11 renamed them) and no item-table first input (T-14 put a Choose check box there); the one check box it uses is the area editor's "I checked the pitch and rise direction" box where it applies. So it was never exposed to either, and it passes as written.

Run on 2026-11-08 on the integration tip ac3cf07b2 (wave 109), one browser job at a time on my dev server (port 8127): `node browser/tabular.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-t05-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
Tabular PASS: 2 runs, 16 checks, 4 captures
```

Captures in `runs/`: 4 PNG (also the CSV and XLSX files the journey downloaded, where it downloads any). What the journeys prove, what they leave short and the verdict: `../2026-11-08-t05-analysis/README.md`.
