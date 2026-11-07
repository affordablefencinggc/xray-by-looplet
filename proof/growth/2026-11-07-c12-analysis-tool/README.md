# C-12 analysis: the tool journey, run unchanged

`browser/note-tool.mjs` is a byte-identical copy of `proof/growth/2026-11-04-c12c-note-click-tool/browser/note-tool.mjs` (SHA-256 starts ea2e578f235b). It was NOT edited: this is the original journey, not a derived one.

Run on 2026-11-08 (06:49 to about 07:00 Brisbane) on a tree equal to commit 009f9a50c, one browser job at a time on my dev server (port 8127), as one of the six journeys the C-12 row cites (`run-chain.sh` in `../2026-11-07-c12-analysis/` ran them one after another): `node browser/note-tool.mjs http://127.0.0.1:8127/`.

Result: 13/13 checks held at both sizes; prints PASS: all checks held; exit 0.

Files: `browser/note-tool.mjs.out.txt` (the console output and the exit line), `browser/note-tool.json` (the evidence), `runs/desktop-1280x800/` and `runs/tablet-834x1112/` (4 captures in all). Filed in the screenshot library under C/C-12 with the label c12-tool.

What the journey asserts, what is met and what is short for the row: `../2026-11-07-c12-analysis/README.md`.
