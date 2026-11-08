# N-01 analysis: n01-mentions-import (run unchanged)

PASS: 5 checks at desktop 1280x800 and 5 at tablet 834x1112, 0 browser errors.

It checks: a mentions CSV (document, circuit, board) with a blank cell or a short row is refused whole with one sentence per bad line; a good file imports with each mention's file and line as its source; the identity check then judges the imported mentions (a board mismatch, a mention that is not in the circuit list, a circuit on no schedule); and all of it survives a reload.

`browser/n01-mentions-import.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-n01-mentions-import/browser/n01-mentions-import.mjs` (SHA-256 starts ec8a301dcda2, checked with `cmp`). NOTHING was edited.

Words and hooks searched for renaming before trusting it: Every locator word and hook it uses is still in the page. Its hooks `data-mention-import` and `data-mention-import-status` are built from the `marker` prop of `CsvImportBox` (a plain search of `src` for them finds nothing, the page has them).

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd browser` then `node n01-mentions-import.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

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

Captures in this folder: 8 PNG. Opened: `runs/desktop-1280x800/01-bad-file-refused.png`, `03-identity-check-judges-imported-mentions.png` at desktop and at tablet. Not opened: `02` and `04` at both sizes, `01` at tablet. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
