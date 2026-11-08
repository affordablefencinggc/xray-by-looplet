# N-01 analysis: n01-label-fit (DERIVED copy)

FAIL, further on: an assertion at line 193 expects a way label ending "... - LONG-1" and finds "Way 4 - LONG-1". The fixture and the checks before it ran.

It checks: round 1 of the label fit work.

`n01-label-fit.mjs` is a DERIVED copy of `proof/growth/2026-10-26-n01-label-fit/n01-label-fit.mjs` (original SHA-256 starts c172daa8992b). It differs in exactly this: the diagram note hook `[data-electrical-diagram-scroll-note]` changed to `[data-electrical-diagram-fit-note]` in two places and the check id "diagram-sideways-scroll-note-remains-visible" renamed "diagram-fit-note-remains-visible". The exact change is `diffs/n01-label-fit.mjs.diff` (`diff -u`); the first line of the copy says it is derived.

Words and hooks searched for renaming before trusting it: The label shapes this journey expects (an end shortened with three dots, the way label cut to its id) are those before Walk 38 (7a76800d1); since then long ids are shortened in the middle and a way label that fits is kept whole. Round 1 is superseded by Walk 38 (`../2026-11-08-n01-analysis-label-fit-2/`); I did not update it further.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd ` then `node n01-label-fit.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^
AssertionError [ERR_ASSERTION]: The input did not match the regular expression /\.\.\. - LONG-1$/. Input:
'Way 4 - LONG-1'
    at journey (file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-label-fit-derived/n01-label-fit.mjs:193:10)
    at async file:///C:/repos/xray-engine-w-editor/proof/growth/2026-11-08-n01-analysis-label-fit-derived/n01-label-fit.mjs:222:37 {
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: 'Way 4 - LONG-1',
  expected: /\.\.\. - LONG-1$/,
  operator: 'match',
  diff: 'simple'
}
```

Captures in this folder: 0 PNG. Opened: no captures. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
