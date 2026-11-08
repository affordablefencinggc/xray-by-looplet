# N-07 analysis: n07-wave1 (run unchanged)

FAIL: AssertionError at line 111: the load row's source field says "Imported from pasted CSV 1, line 2" and the journey expects "Imported from pasted CSV, line 2".

It checks: the first N-07 journey: a pasted load and way CSV with phase and equipment columns imports, each row keeps its file and line as its source, the board schedule shows used and spare ways and the way equipment table shows the imported equipment, and a three-phase circuit with an unstated way phase says its phase comparison could not be checked.

`browser/n07-wave1.mjs` is a **byte-identical copy** of `proof/growth/2026-10-25-n-phases/browser/n07-wave1.mjs` (SHA-256 starts d4d6c0bababf, checked with `cmp`). NOTHING was edited.

Words searched for renaming before trusting it: Two things moved on purpose. (1) Each pasted batch is now numbered (`nextPastedCsvName`: "pasted CSV 1", "pasted CSV 2"). (2) The board and equipment tables became cards in the 10-26 audit fixes. A derived copy with the first word changed in its three places (`../2026-11-08-n07-analysis-wave1-derived/`) stops at the second: it expects the table row "DB-1 6 3 3 4, 5, 6" and the page now says "Board DB-1 Total ways 6 Used 3 Spare 3 Spare way numbers 4, 5, 6". The journey is superseded by `phase-audit-wave1` (10-26) and `phase-schedule` (10-30); I did not update it further.

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd browser` then `node n07-wave1.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
+ actual - expected
+ 'Imported from pasted CSV 1, line 2'
- 'Imported from pasted CSV, line 2'
                           ^
    at journey (file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-wave1/browser/n07-wave1.mjs:111:12)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-wave1/browser/n07-wave1.mjs:154:37 {
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: 'Imported from pasted CSV 1, line 2',
  expected: 'Imported from pasted CSV, line 2',
```

Captures in this folder: 0 PNG. Opened: no captures (the run stopped before its first capture). What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
