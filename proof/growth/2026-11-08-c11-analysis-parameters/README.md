# C-11 analysis: c11 (run unchanged)

PASS: room 13, driven 7, offset 7 and dxf 5 checks at desktop 1280x800 and at tablet 834x1112 (four scenarios, 64 checks in all). It checks that named parameters drive a rectangle room and an offset wall in one undo step and in dependency order, a door that would no longer fit is refused in a sentence naming it and the wall, a driven wall's ends cannot be typed, moved or turned, and parameters and constraints survive a reload, the JSON backup and an unchanged DXF.

`browser/c11.mjs` is a **byte-identical copy** of `proof/growth/2026-10-30-c11-parameters/browser/c11.mjs` (SHA-256 starts a1751420db06, checked with `cmp`). NOTHING was edited. Its helpers (`walk-lib.mjs`, `editor-lib.mjs`) are read from their own packages by relative path.

Before trusting it I searched it for words the app has renamed since it was written (the U-11 CSV columns, the T-14 Choose box, the U-10 preview names, the wave 105 placedLabel names): it reads no CSV and no item table and no preview or Transform-card name; the word "follows" in its checks is the Parameters panel's own sentence. It passes as written.

Run on 2026-11-08 on the integration tip b47d0392b (wave 110), one browser job at a time on my dev server (port 8127): `node browser/c11.mjs http://127.0.0.1:8127/` (the chain script is `run-chain.sh` in `../2026-11-08-c11-analysis/`). Green run only; the package's own red runs (deliberate breaks of src) were not repeated.

Console output of the run:

```
ok   desktop-1280x800/room: 13/13 checks held
ok   tablet-834x1112/room: 13/13 checks held
ok   desktop-1280x800/driven: 7/7 checks held
ok   tablet-834x1112/driven: 7/7 checks held
ok   desktop-1280x800/offset: 7/7 checks held
ok   tablet-834x1112/offset: 7/7 checks held
ok   desktop-1280x800/dxf: 5/5 checks held
ok   tablet-834x1112/dxf: 5/5 checks held
PASS: all checks held
```

Captures in `runs/`: 14 PNG. What the journeys prove, what they leave short and the verdict: `../2026-11-08-c11-analysis/README.md`.
