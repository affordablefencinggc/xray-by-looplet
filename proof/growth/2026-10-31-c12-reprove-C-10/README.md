# C-10 re-proof (w-editor): blocks, after the C-12 placed notes

Run date: 2026-10-31 (local).
Code under test: `a1ae387ec28231681b980eec1570db93e80df3f3` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tip `8584a22a5` (wave 43). The run recorded a clean source tree (`source.changes` empty).
Result: PASS at desktop 1280x800 and tablet 834x1112: 86 checks over both sizes (43 each), 0 failed, 0 browser errors.

## Why this re-run

C-12 (a) changed model.ts and drawing.ts (the notes collection and how the plan draws it), which C-10 lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10 and D-07 expired, 52 of 56 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c01-reprove-C-10/browser/` (each file compared with cmp: equal): `browser/c10.mjs` (SHA-256 `f7ced8fa44554f477d8b2d6b1a9b3e9e683b8a7ab4c8cab3a2f41d60cf548c14`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-C-10/browser/c10.mjs http://127.0.0.1:8127/ (the independent DXF reader tests/read_dxf_blocks.py is the previous package's, copied unchanged)`. Console output and evidence JSON in `browser/` (browser/c10.json, browser/c10.out.txt).

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-31-c01-reprove-C-10/browser/c10.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 14 captures: 2 byte for byte equal to the previous run's, 12 differ. The pixel diff puts the desktop differences inside the inspector column (x 1028 to 1250: the new closed 'Notes' panel row, and the rows below it moved down). At tablet the inspector is longer by that row, so the page is scrolled further and the plan sits higher in 00-make-block-form.png (310,451 pixels differ). I opened tablet 00-make-block-form.png and the previous run's: the same form, same values, with 'Notes . 0 on this level' above 'Design objects' and the page scrolled about 54 px further. The other differing captures were located by the pixel diff and not opened one by one.

## Proposed register wording

C-10 remains verified on code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Blocks behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Code: `src/studio/architect/blockSchema.ts`; `src/studio/architect/blockGeometry.ts`; `src/studio/architect/blocks.ts`; `src/studio/architect/BlocksSection.tsx`; `src/studio/architect/dxfBlocks.ts`; `src/studio/architect/model.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/annotationDelta.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-C-10/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
