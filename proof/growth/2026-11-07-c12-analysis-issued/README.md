# C-12 analysis: the issued journey, run unchanged

`browser/issued-notes.mjs` is a byte-identical copy of `proof/growth/2026-11-01-c12b-issued-notes/browser/issued-notes.mjs` (SHA-256 starts e1a539ed717e). It was NOT edited: this is the original journey, not a derived one.

Run on 2026-11-08 (06:49 to about 07:00 Brisbane) on a tree equal to commit 009f9a50c, one browser job at a time on my dev server (port 8127), as one of the six journeys the C-12 row cites (`run-chain.sh` in `../2026-11-07-c12-analysis/` ran them one after another): `node browser/issued-notes.mjs http://127.0.0.1:8127/`.

Result: 15/15 checks held at both sizes; prints PASS: all checks held; exit 0.

Files: `browser/issued-notes.mjs.out.txt` (the console output and the exit line), `browser/issued-notes.json` (the evidence), `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (6 captures in all). Filed in the screenshot library under C/C-12 with the label c12-issued.

What the journey asserts, what is met and what is short for the row: `../2026-11-07-c12-analysis/README.md`.
