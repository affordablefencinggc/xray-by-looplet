# Stale-harness sweep: t08-area-duplicates (original, run unchanged)

FAILS at the first viewport (desktop), at its first CSV check (`only the separate area is counted`): the summary CSV's `Quantity` and `OverlapExcludedQuantity` columns are now named with their unit (`Quantity (m or m2 or ea per Unit)`), so the journey reads `undefined` and prints `Quantity: null`. The app's numbers are right (Held 2, Excluded 0, Measurements 1 are read from columns whose names did not change).

`browser/t08-area-duplicates.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-t08-area-duplicates/browser/t08-area-duplicates.mjs` (SHA-256 starts d67545e3258c, checked with `cmp`); its `fixture/` folder is a byte-identical copy too. NOTHING was edited. Register row: T-08 (partial, not ticked).

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t08-area-duplicates.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
AssertionError [ERR_ASSERTION]: only the separate area is counted: {"Quantity":null,"Measurements":1,"Held":2,"Excluded":0,"ExcludedQuantity":null}
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '==',
  diff: 'simple'
}
```

Captures in `runs/`: 0 PNG.

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
