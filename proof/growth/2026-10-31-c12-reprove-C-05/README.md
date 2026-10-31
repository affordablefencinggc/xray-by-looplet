# C-05 re-proof (w-editor): coordinate systems, after the C-12 placed notes

Run date: 2026-10-31 (local).
Code under test: `a1ae387ec28231681b980eec1570db93e80df3f3` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tip `8584a22a5` (wave 43). The run recorded a clean source tree (`source.changes` empty).
Result: PASS at desktop 1280x800 and tablet 834x1112: 92 checks over both sizes (46 each), 0 failed, 0 browser errors.

## Why this re-run

C-12 (a) changed model.ts (the notes collection), which C-05 lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10 and D-07 expired, 52 of 56 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c01-reprove-C-05/browser/` (each file compared with cmp: equal): `browser/coordinates.mjs` (SHA-256 `067fe2a6104b554233a62f5bc9d82ae935d5fa49259e3c017506a58274ea88b7`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-C-05/browser/coordinates.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/coordinates.json, browser/coordinates.out.txt).

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-31-c01-reprove-C-05/browser/coordinates.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 10 captures: 6 byte for byte equal to the previous run's, 4 differ, all four at tablet size. The pixel diff (node_modules/.cache/pixel-diff.mjs) puts the differences in the inspector column (x 613 to 804): a block 192 px wide, which is the new closed 'Notes' panel row added to the inspector, and a strip 5 px high at the bottom of two captures. The desktop captures hold no differing pixel. I opened tablet 02-coordinates-panel.png: it shows the coordinates panel as before with a 'Notes . 0 on this level' row above 'Design objects'; nothing else differs. The other three differing captures were located by the pixel diff and not opened one by one.

## Proposed register wording

C-05 remains verified on code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Coordinate systems behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-C-05/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
