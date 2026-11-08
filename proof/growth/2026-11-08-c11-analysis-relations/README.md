# C-11 analysis: relations (run unchanged)

PASS: scenario parallel 25 and scenario chain 19 checks at each size (44 per size, 88 in all). It checks that a wall is kept parallel, perpendicular, the same length as, or joined to another wall with no parameter; the base wall carries it in the same undo step through chains in any stored order; an edit of what a relation fixes is refused in a sentence naming the relation and the wall to change.

`browser/relations.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-c11-relations/browser/relations.mjs` (SHA-256 starts 5c6864385b14, checked with `cmp`). NOTHING was edited. Its helpers (`walk-lib.mjs`, `editor-lib.mjs`) are read from their own packages by relative path.

Before trusting it I searched it for words the app has renamed since it was written (the U-11 CSV columns, the T-14 Choose box, the U-10 preview names, the wave 105 placedLabel names): it reads no CSV and no item table and no preview or Transform-card name; the word "follows" in its checks is the Parameters panel's own sentence. It passes as written.

Run on 2026-11-08 on the integration tip b47d0392b (wave 110), one browser job at a time on my dev server (port 8127): `node browser/relations.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-c11-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
ok   desktop-1280x800/parallel: 25/25 checks held
ok   desktop-1280x800/chain: 19/19 checks held
ok   tablet-834x1112/parallel: 25/25 checks held
ok   tablet-834x1112/chain: 19/19 checks held
PASS: all checks held
```

Captures in `runs/`: 10 PNG. What the journeys prove, what they leave short and the verdict: `../2026-11-08-c11-analysis/README.md`.
