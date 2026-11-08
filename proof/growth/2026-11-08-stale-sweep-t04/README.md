# Stale-harness sweep: t04-area-deductions (original, run unchanged)

FAILS at the first viewport (desktop), at `summary CSV carries the net area`: the CSV row printed in the message shows `Quantity (m or m2 or ea per Unit)` = 72.5, the right net area, under a header the journey no longer finds. The four captures it took before stopping are in `runs/`.

`browser/t04-area-deductions.mjs` is a **byte-identical copy** of `proof/growth/2026-10-22-t04-area-deductions/browser/t04-area-deductions.mjs` (SHA-256 starts b39f13c1734c, checked with `cmp`); its `fixture/` folder is a byte-identical copy too. NOTHING was edited. Register row: T-04 (TICKED).

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t04-area-deductions.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
AssertionError [ERR_ASSERTION]: summary CSV carries the net area: {"Drawing":"Synthetic-T04-Room.pdf","Item":"Floor","Measures":"area","Unit":"m2","Sheet":"all","Measurements":"1","Quantity (m or m2 or ea per Unit)":"72.5","WasteP
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '==',
  diff: 'simple'
}
```

Captures in `runs/`: 4 PNG, and 4 in `runs-red/` (the captures a failing run took before it stopped, copied there so that the screenshot library files them as red).

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
