# N-07 analysis: n07-wave1 (DERIVED copy)

FAIL, further on: AssertionError at line 120: the board card reads "Board DB-1 Total ways 6 Used 3 Spare 3 Spare way numbers 4, 5, 6" and the journey expects the table row text matching /DB-1 6 3 3 4, 5, 6/.

It checks: the first N-07 journey (see `../2026-11-08-n07-analysis-wave1/`).

`browser/n07-wave1.mjs` is a DERIVED copy of `proof/growth/2026-10-25-n-phases/browser/n07-wave1.mjs` (original SHA-256 starts d4d6c0bababf). It differs in exactly this: the source name the page now gives a pasted CSV batch ("Imported from pasted CSV 1, line 2") in the three places that expect "Imported from pasted CSV, line 2". The exact change is `browser/diffs/n07-wave1.mjs.diff` (`diff -u`); the first line of the copy says it is derived.

Words searched for renaming before trusting it: The page draws the board totals and the way equipment as cards since the 10-26 audit fixes; this journey was written for the tables. Superseded by `phase-audit-wave1` (10-26, derived copy passes 8 checks a size) and `phase-schedule` (10-30, derived copy passes 8 a size); not updated further.

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd browser` then `node n07-wave1.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
AssertionError [ERR_ASSERTION]: The input did not match the regular expression /DB-1 6 3 3 4, 5, 6/. Input:
'Board DB-1 Total ways 6 Used 3 Spare 3 Spare way numbers 4, 5, 6'
    at journey (file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-wave1-derived/browser/n07-wave1.mjs:120:12)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n07-analysis-wave1-derived/browser/n07-wave1.mjs:155:37 {
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: 'Board DB-1 Total ways 6 Used 3 Spare 3 Spare way numbers 4, 5, 6',
  expected: /DB-1 6 3 3 4, 5, 6/,
  operator: 'match',
  diff: 'simple'
}
```

Captures in this folder: 0 PNG. Opened: no captures. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
