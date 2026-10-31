# D-08 reproof, wave 37

Code commit: 2ca7a7f1b453597380fcf238dbf86e4f252a7fce
Code changed by this branch: src/studio/architect/ArchitectSheets.tsx.
Harness: browser/d08-viewport-scales.mjs, SHA-256 411c6e5ee6476bac5dcab0ff6544012e7ab21a2b1fd5eebd2d985030006958f3.
Result: PASS, 8 checks across desktop 1280x800 and tablet 834x1112; 6 captures; 0 browser errors.

The synthetic design is 9000x6000 mm. At 1:50 it occupies 180x120 mm; at 1:100, 90x60 mm; at 1:200, 45x30 mm. An independent PDF operator-list reader finds each scale's three horizontal and two vertical dimensions only inside its own viewport, with no matching dimensions at the other two scales. Changing one scale and reloading preserves the saved result. The JSON and test log are browser/d08-viewport-scales.json and tests/run.log. All 6 captures were opened and read.

Pin: Code commit 2ca7a7f1b453597380fcf238dbf86e4f252a7fce. Code: src/studio/architect/ArchitectSheets.tsx. Re-proof: proof/growth/2026-10-30-exchange-i14-reproof-D-08-wave37/README.md.
Chief re-pin pending; no register edit or verified-row claim.
