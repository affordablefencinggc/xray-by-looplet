# C-13 analysis: the effects journey, run unchanged

Not about plot styles: the four cleanup-only effects found on the way (wk-effects, wave 84). The C-13 row cites it, so it was run as well.

`browser/hide-show-journey.mjs` (SHA-256 starts bfc2d64e0cbf), `browser/activity-harness.mjs` (SHA-256 starts 21b708f93920), `browser/hide-hook.mjs` (SHA-256 starts d20729b93aa6) are **byte-identical copies** of the files of the same names in `proof/growth/2026-11-06-cleanup-only-effects/browser/`. NOTHING was edited: this is the original journey, not a derived one.

Run on 2026-11-08 (about 08:13 Brisbane) on a tree equal to the integration tip 213239c91 (wave 105), one browser job at a time on my dev server (port 8127), as one of the five journeys the C-13 row cites (`run-chain.sh` in `../2026-11-08-c13-analysis/` ran them one after another): `node browser/hide-show-journey.mjs http://127.0.0.1:8127/`. Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (`browser/hide-show-journey.mjs.out.txt`):

```
ok   desktop-1280x800/confirm: 5/5 checks held
ok   desktop-1280x800/takeoff: 7/7 checks held
ok   desktop-1280x800/archive: 6/6 checks held
ok   desktop-1280x800/ncc: 3/3 checks held
ok   desktop-1280x800/strict: 4/4 checks held
ok   tablet-834x1112/confirm: 5/5 checks held
ok   tablet-834x1112/takeoff: 7/7 checks held
ok   tablet-834x1112/archive: 6/6 checks held
ok   tablet-834x1112/ncc: 3/3 checks held
ok   tablet-834x1112/strict: 4/4 checks held
PASS: all checks held
exit 0
```

Evidence `browser/hide-show-journey.json`, captures in `runs/` (18 PNG; filed in the screenshot library under C/C-13 with the label c13-effects).

What the journey asserts, what is met and what is short for the row: `../2026-11-08-c13-analysis/README.md`.
