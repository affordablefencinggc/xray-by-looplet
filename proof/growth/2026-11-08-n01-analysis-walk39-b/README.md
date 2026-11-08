# N-01 analysis: walk39-b (run unchanged)

PASS: "green desktop-1280x800 PASS", "green tablet-834x1112 PASS".

It checks: Walk 39 item B: a legacy design with no supply shows no feed path, a board feed rolls the child load into the parent, the voltage path total, the supply-to-board path drawn above the circuit branches (supply -> MB-1 -> SB-2) and the diagram total equal to the schedule total (17 kW), all after a reload too.

`h1/walk39-b.mjs` is a **byte-identical copy** of `proof/growth/2026-10-26-walk39-electrical-b/h1/walk39-b.mjs` (SHA-256 starts 9d79d69a1c1c, checked with `cmp`). NOTHING was edited. It takes `<baseUrl> <outDir> green`.

Words and hooks searched for renaming before trusting it: Every locator word it uses is found or is built from pieces the passing run still finds.

Run on 2026-11-08 on the integration tip 133d7f58a (wave 115), one browser job at a time on my dev server (port 8127): `cd h1` then `node walk39-b.mjs http://127.0.0.1:8127/` (the chains are `run-chain*.sh` in `../2026-11-08-n01-analysis/`).

Console output of the run (first lines):

```
green desktop-1280x800 PASS
green tablet-834x1112 PASS
Walk 39 item B green proof passed at desktop and tablet.
```

Captures in this folder: 10 PNG. Opened: `out/desktop-1280x800/04-supply-to-board-diagram.png` and `out/tablet-834x1112/04-supply-to-board-diagram.png`. Not opened: 01, 02, 03 and 05 at both sizes. What the journey proves, what it leaves short and the verdict: `../2026-11-08-n01-analysis/README.md`.
