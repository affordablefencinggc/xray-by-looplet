# Stale-harness sweep: t05-area-basis (original, run unchanged)

FAILS at the first viewport (desktop), at its 11th check (`the room is a plan area, and its plan area is its quantity`): the evidence CSV's `Quantity` column is now `Quantity (m or m2 or ea per Unit)`. Ten checks passed before it. It reads its fixture and geometry from the t08-area-duplicates package by relative path, so no fixture copy is needed.

`browser/t05-area-basis.mjs` is a **byte-identical copy** of `proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs` (SHA-256 starts 755015ec2cd3, checked with `cmp`). NOTHING was edited. Register row: T-05 (partial, not ticked); also named in the T-08 text.

Run on 2026-11-08 on the integration tip 41eee06fb (wave 108), one browser job at a time on my dev server (port 8127): `node browser/t05-area-basis.mjs http://127.0.0.1:8127/` (the chain scripts are `run-chain.sh` and `run-chain-derived.sh` in `../2026-11-08-stale-sweep/`). No deliberate-break red run was made (the originals keep their own).

Console output of the run (stack frames left out):

```
the room is a plan area, and its plan area is its quantity: {"Record type":"measurement","Drawing":"Active drawing","Item":"Roofing","Measurement":"Room","Entity type":"area","Entity ID":"ry6cdw4","Unit":"m^2","Sheet":"1","Measure
T-05 GREEN RUN FAIL
```

Captures in `runs/`: 3 PNG, and 3 in `runs-red/` (the captures a failing run took before it stopped, copied there so that the screenshot library files them as red).

Why it failed or passed, which rows cite it, what it leaves short: `../2026-11-08-stale-sweep/README.md`.
