# Stale-harness sweep: t08-marker-duplicates (original, run unchanged)

FAILS at the first viewport (desktop), at its first CSV check (`two counted, two held, none excluded`): the `Quantity` column of the summary CSV is now `Quantity (m or m2 or ea per Unit)`, so the journey reads NaN where it expects 2. Held 2, Excluded 0 and Measurements 2 are right.

`browser/t08-marker-duplicates.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-t08-marker-duplicates/browser/t08-marker-duplicates.mjs` (SHA-256 starts c3a592610dec, checked with `cmp`); its `fixture/` folder is a byte-identical copy too. NOTHING was edited. Register row: T-08 (partial, not ticked).

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t08-marker-duplicates.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
AssertionError [ERR_ASSERTION]: two counted, two held, none excluded: {"Quantity":null,"Measurements":2,"Held":2,"Excluded":0,"ExcludedQuantity":null}
+ actual - expected
  [
+   NaN,
    2,
-   2,
    0
  ]
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: [ NaN, 2, 0 ],
  expected: [ 2, 2, 0 ],
  operator: 'deepStrictEqual',
  diff: 'simple'
```

Captures in `runs/`: 0 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
