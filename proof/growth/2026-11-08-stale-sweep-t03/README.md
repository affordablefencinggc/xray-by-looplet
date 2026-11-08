# Stale-harness sweep: t03-sheet-set-totals (original, run unchanged)

FAILS at the first viewport (desktop) before it reaches the CSV: the item table's rows now start with a Choose check box (T-14), so the journey's item-name read (`td input`, the first input of the row) returns the check box's value `on` instead of `Boundary fence`, `Floor slab`, `Posts`, `Slab edge`. The CSV `Quantity` rename would be the next failure. The three sheet captures it took before stopping are in `runs/`.

`browser/t03-sheet-set-totals.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-t03-sheet-set-totals/browser/t03-sheet-set-totals.mjs` (SHA-256 starts 610664c520e2, checked with `cmp`); its `fixture/` folder is a byte-identical copy too. NOTHING was edited. Register row: T-03 (TICKED).

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t03-sheet-set-totals.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected
  [
+   'on'
-   'Boundary fence',
-   'Floor slab',
-   'Posts',
-   'Slab edge'
  ]
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: [ 'on' ],
  expected: [ 'Boundary fence', 'Floor slab', 'Posts', 'Slab edge' ],
  operator: 'deepStrictEqual',
```

Captures in `runs/`: 3 PNG, and 3 in `runs-red/` (the captures a failing run took before it stopped, copied there so that the screenshot library files them as red).

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
