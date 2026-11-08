# N-07 analysis: n07-boards-import (run unchanged)

PASS: 5 checks at desktop 1280x800 and 5 at tablet 834x1112, 4 captures a size, 0 browser errors.

It checks: a boards CSV (board, total ways) imports all or nothing with one sentence per bad line, each way count keeps its file and line as its source, the board schedule judges the imported boards (a circuit on way 3 of a two-way board is named: "Circuit C1 is on way 3, but board DB-1 only has 2 ways."), and it survives a reload.

`browser/n07-boards-import.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-n07-boards-import/browser/n07-boards-import.mjs` (SHA-256 starts dbbb1d98d889, checked with `cmp`). NOTHING was edited.

Words searched for renaming before trusting it: No renamed word in the way: every locator word and hook it uses is found (the hooks `data-board-import` and `data-board-import-status` are built from the `marker` prop of `CsvImportBox`).

Run on 2026-11-08 on the integration tip 81d74f9e1 (wave 117), one browser job at a time on my dev server (port 8127): `cd browser` then `node n07-boards-import.mjs http://127.0.0.1:8127/` (the chains are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-n07-analysis/`).

Console output of the run (first lines):

```
{
  "result": "PASS",
  "runs": [
    {
      "name": "desktop-1280x800",
      "checks": 5,
      "screenshots": 4
    },
    {
      "name": "tablet-834x1112",
      "checks": 5,
      "screenshots": 4
    }
  ],
```

Captures in this folder: 8 PNG. Opened: `runs/desktop-1280x800/03-schedule-judges-imported-boards.png`. Not opened: the other seven. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n07-analysis/README.md`.
