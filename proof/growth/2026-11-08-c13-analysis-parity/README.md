# C-13 analysis: the parity journey, run unchanged

The oldest journey (1:50 plan, screen lines against the PDF's operators).

`browser/c13-screen-pdf-style-parity.mjs` (SHA-256 starts e60795c4e0a6) is a **byte-identical copy** of the file of the same name in `proof/growth/2026-10-22-c13-screen-pdf-style-parity/browser/`. NOTHING was edited: this is the original journey, not a derived one.

Run on 2026-11-08 (about 08:13 Brisbane) on a tree equal to the integration tip 213239c91 (wave 105), one browser job at a time on my dev server (port 8127), as one of the five journeys the C-13 row cites (`run-chain.sh` in `../2026-11-08-c13-analysis/` ran them one after another): `node browser/c13-screen-pdf-style-parity.mjs http://127.0.0.1:8127/`. Green run only; the journey's own red run (deliberate breaks of src) was not repeated.

Output of the run (`browser/c13-screen-pdf-style-parity.mjs.out.txt`):

```
[desktop-1280x800] {"style parity":"186 screen lines, 7 distinct width/colour styles, all present in the PDF at 1:50; 9 held to the 0.18-0.9 pt legible band"}
[tablet-834x1112] {"style parity":"186 screen lines, 7 distinct width/colour styles, all present in the PDF at 1:50; 9 held to the 0.18-0.9 pt legible band"}
C-13 PASS
exit 0
```

Evidence `browser/c13-screen-pdf-style-parity.json`, captures in `runs/` (4 PNG; filed in the screenshot library under C/C-13 with the label c13-parity).

What the journey asserts, what is met and what is short for the row: `../2026-11-08-c13-analysis/README.md`.
