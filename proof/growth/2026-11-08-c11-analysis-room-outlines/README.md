# C-11 analysis: room-outlines (run unchanged)

PASS: 22 checks at each size. It checks that a rectangle room carries its floor slab and its roof (Add floor slab, Add roof), one parameter change moves walls, slab and roof together in one undo step, a driven slab or roof cannot be edited, moved, turned or scaled (refused in a sentence naming Width and Depth), and Release or deleting lets go.

`browser/room-outlines.mjs` is a **byte-identical copy** of `proof/growth/2026-11-06-c11-room-outlines/browser/room-outlines.mjs` (SHA-256 starts 36e73eb5392d, checked with `cmp`). NOTHING was edited. Its helpers (`walk-lib.mjs`, `editor-lib.mjs`) are read from their own packages by relative path.

Before trusting it I searched it for words the app has renamed since it was written (the U-11 CSV columns, the T-14 Choose box, the U-10 preview names, the wave 105 placedLabel names): it reads no CSV and no item table and no preview or Transform-card name; the word "follows" in its checks is the Parameters panel's own sentence. It passes as written.

Run on 2026-11-08 on the integration tip b47d0392b (wave 110), one browser job at a time on my dev server (port 8127): `node browser/room-outlines.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-c11-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
ok   desktop-1280x800/room-outlines: 22/22 checks held
ok   tablet-834x1112/room-outlines: 22/22 checks held
PASS: all checks held
```

Captures in `runs/`: 10 PNG. What the journeys prove, what they leave short and the verdict: `../2026-11-08-c11-analysis/README.md`.
