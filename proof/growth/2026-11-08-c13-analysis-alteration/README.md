# C-13 analysis: the alteration journey, run unchanged

The real Download Issued PDF button on the alteration issue set; the PDF is read back from its operators and text positions.

`browser/c13-alteration-pdf.mjs` (SHA-256 starts a390211f62dd), `browser/pdf-pages.mjs` (SHA-256 starts d82166d3f93c), `browser/render-pdf-pages.mjs` (SHA-256 starts 82eaadf95a71) are **byte-identical copies** of the files of the same names in `proof/growth/2026-11-06-c13-alteration-pdf/browser/`. NOTHING was edited: this is the original journey, not a derived one.

Run on 2026-11-08 (about 08:13 Brisbane) on a tree equal to the integration tip 213239c91 (wave 105), one browser job at a time on my dev server (port 8127), as one of the five journeys the C-13 row cites (`run-chain.sh` in `../2026-11-08-c13-analysis/` ran them one after another): `node browser/c13-alteration-pdf.mjs http://127.0.0.1:8127/`. Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (`browser/c13-alteration-pdf.mjs.out.txt`):

```
ok   desktop-1280x800/plotted: 22/22 checks held
ok   desktop-1280x800/fit: 7/7 checks held
ok   tablet-834x1112/plotted: 22/22 checks held
ok   tablet-834x1112/fit: 7/7 checks held
ok   both sizes/plotted: the downloaded PDFs have the same drawing operators
ok   both sizes/fit: the downloaded PDFs have the same drawing operators
PASS: all checks held
exit 0
```

Evidence `browser/c13-alteration-pdf.json`, captures in `runs/` (14 PNG; filed in the screenshot library under C/C-13 with the label c13-alteration).

What the journey asserts, what is met and what is short for the row: `../2026-11-08-c13-analysis/README.md`.
