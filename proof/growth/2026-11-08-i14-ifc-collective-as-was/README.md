# I-14, the IFC report's collective line: the CAD-footer journey as it was, run on the changed code (2026-11-08)

**FAIL**, as it should: at its first IFC check, on desktop 1280x800,

```
ifc-report-names-each-loss-with-its-count: {"editable-design":null,"rooms":2,"dimensions":4,"grids":4,"door-operation":2,"drawings":1} expected {"rooms":2,"dimensions":4,"grids":4,"door-operation":2,"drawings":1}
```

The page now shows a new first loss in the IFC report, "the editable X-Ray design" (conversionReport.ts, commit `ec89ea1a1`), which the journey's expected list did not have. Nothing else in the report changed.

`browser/i14-conversion-reports.mjs` is a **byte-identical copy** (`cmp`, SHA-256 starts acde5e1f707a) of `proof/growth/2026-11-08-i14-analysis-conversion-reports-derived/browser/i14-conversion-reports.mjs`, and `verify/` of that folder's `verify/`: the journey exactly as it stood at the I-14 analysis. NOTHING was edited. The updated copy that passes is `../2026-11-08-i14-ifc-collective/browser/i14-conversion-reports.mjs`, with three marked changes and its exact `diff -u` in that folder's `diffs/`.

Run on 2026-11-08 on the branch `feature/fix-ifc-collective-1108` (the wave 113 integration tip `76943e474` merged, plus the code commit), on my dev server (port 8127): `node i14-conversion-reports.mjs --base=http://127.0.0.1:8127/` from `browser/`. No capture was taken: the run stopped before its first one.

What the whole item did and the proof: `../2026-11-08-i14-ifc-collective/README.md`.
