# C-13 analysis: the styles journey, run unchanged

A person declares plot styles in Drawing sheets with the keyboard, sees them on the paper preview, exports the PDF, which is read back.

`browser/plot-styles.mjs` (SHA-256 starts 67ec568f1cbe), `browser/pdf-marks.mjs` (SHA-256 starts 7d4787780c32) are **byte-identical copies** of the files of the same names in `proof/growth/2026-10-27-c13-plot-styles/browser/`. NOTHING was edited: this is the original journey, not a derived one.

Run on 2026-11-08 (about 08:13 Brisbane) on a tree equal to the integration tip 213239c91 (wave 105), one browser job at a time on my dev server (port 8127), as one of the five journeys the C-13 row cites (`run-chain.sh` in `../2026-11-08-c13-analysis/` ran them one after another): `node browser/plot-styles.mjs http://127.0.0.1:8127/`. Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (`browser/plot-styles.mjs.out.txt`):

```
[desktop-1280x800] 42 checks passed
[tablet-834x1112] 42 checks passed
C-13 GREEN RUN PASS
exit 0
```

Evidence `browser/plot-styles.json`, captures in `runs/` (14 PNG; filed in the screenshot library under C/C-13 with the label c13-styles).

What the journey asserts, what is met and what is short for the row: `../2026-11-08-c13-analysis/README.md`.
