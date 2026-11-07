# C-13 analysis: the issue journey, run unchanged

An issue keeps its plot styles (Part B) and a refusal marks only the box that caused it (Part A). It imports `pdf-marks.mjs` from the ORIGINAL plot-styles package, which is unchanged.

`browser/c13-issue-styles.mjs` (SHA-256 starts 04ddc35d2358) is a **byte-identical copy** of the file of the same name in `proof/growth/2026-10-28-c13-issue-styles/browser/`. NOTHING was edited: this is the original journey, not a derived one.

Run on 2026-11-08 (about 08:13 Brisbane) on a tree equal to the integration tip 213239c91 (wave 105), one browser job at a time on my dev server (port 8127), as one of the five journeys the C-13 row cites (`run-chain.sh` in `../2026-11-08-c13-analysis/` ran them one after another): `node browser/c13-issue-styles.mjs http://127.0.0.1:8127/`. Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (`browser/c13-issue-styles.mjs.out.txt`):

```
[desktop-1280x800] 27 checks passed
[tablet-834x1112] 27 checks passed
C-13 ISSUE-STYLES GREEN RUN PASS
exit 0
```

Evidence `browser/c13-issue-styles.json`, captures in `runs/` (6 PNG; filed in the screenshot library under C/C-13 with the label c13-issue).

What the journey asserts, what is met and what is short for the row: `../2026-11-08-c13-analysis/README.md`.
