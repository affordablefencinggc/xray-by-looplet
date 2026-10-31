# C-05 re-proof (w-editor): coordinate systems, after the C-12 placed notes, on the tree with wave 49 (I-10)

Run date: 2026-10-31 (local).
Code under test: `53d02c46d579c015f1a3f65c85792568cae569a8` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tips `8584a22a5` (wave 43) and `b6709958e` (wave 49, I-10). The run recorded a clean source tree (`source.changes` empty). This replaces an earlier run of the same harnesses on the tree before wave 49.
Result: PASS at desktop 1280x800 and tablet 834x1112: 92 checks over both sizes (46 each), 0 failed, 0 browser errors.

## Why this re-run

C-12 (a) changed model.ts (the notes collection), which C-05 lists, so the register row's proof expired (proof-expiry on the branch after the wave 49 merge: C-05, C-06, C-10 and D-07 expired, 53 of 57 ticked rows current). The chief asked for one re-proof on the post-I-10 tree.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c01-reprove-C-05/browser/` and byte-identical to codex-1's newest copies (coordinates.mjs) in `proof/growth/2026-10-31-i10-reprove-C-05/browser/` (each file compared with cmp: equal): `browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/coordinates.json, browser/coordinates.out.txt).

## Comparison with the last run

The evidence JSON equals codex-1's I-10 re-proof (`proof/growth/2026-10-31-i10-reprove-C-05/browser/coordinates.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 10 captures: 8 byte for byte equal to codex-1's I-10 re-proof captures, 2 differ (tablet 01b-cursor-on-corner.png and 04-imported-corner.png: 338 and 363 pixels inside a strip 5 px high at the bottom edge, x 622 to 737, y 1062 to 1066, according to the pixel diff). codex-1's tablet 02-coordinates-panel.png, which I opened and which is byte for byte this run's, shows the coordinates panel and the External CAD references card of wave 49 and no Notes row in its view. I did not open the two differing captures: a 5 px strip at the page's bottom edge cannot change what a check reads.

## Proposed register wording

C-05 remains verified on code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Coordinate systems behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
