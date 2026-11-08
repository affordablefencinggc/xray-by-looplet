# Stale-harness sweep: t11-stock-lengths-packs (original, run unchanged)

FAILS at the first viewport (desktop) at its first row look-up (`Floor has a row`): its row finder reads the first input of each row, which is now the Choose check box (T-14). The CSV columns it reads next (`Quantity`, `OrderQuantity`, `PackSize`, `PurchasedQuantity`, `SurplusQuantity`, and the evidence CSV's `Purchased quantity`) all carry their unit now too.

`browser/t11-stock-lengths-packs.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-t11-stock-lengths-packs/browser/t11-stock-lengths-packs.mjs` (SHA-256 starts 2a04ddf0978e, checked with `cmp`); its `fixture/` folder is a byte-identical copy too. NOTHING was edited. Register row: T-11 (TICKED).

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t11-stock-lengths-packs.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
AssertionError [ERR_ASSERTION]: Floor has a row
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
