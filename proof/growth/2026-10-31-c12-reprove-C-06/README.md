# C-06 re-proof (w-editor): drawing layers, after the C-12 placed notes, on the tree with wave 49 (I-10)

Run date: 2026-10-31 (local).
Code under test: `53d02c46d579c015f1a3f65c85792568cae569a8` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tips `8584a22a5` (wave 43) and `b6709958e` (wave 49, I-10). The run recorded a clean source tree (`source.changes` empty). This replaces an earlier run of the same harnesses on the tree before wave 49.
Result: PASS at desktop 1280x800 and tablet 834x1112: layers.mjs 128 checks over both sizes (64 each) and isolate.mjs 54 (27 each), 0 failed, 0 browser errors.

## Why this re-run

C-12 (a) changed model.ts, drawing.ts, selection.ts and drawingLayers.ts (the notes collection joins the objects a layer can hold), so the register row's proof expired (proof-expiry on the branch after the wave 49 merge: C-05, C-06, C-10 and D-07 expired, 53 of 57 ticked rows current). The chief asked for one re-proof on the post-I-10 tree.

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c01-reprove-C-06/browser/` and byte-identical to codex-1's newest copies (layers.mjs, isolate.mjs and editor-lib.mjs) in `proof/growth/2026-10-31-i10-reprove-C-06/browser/` (each file compared with cmp: equal): `browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`), `browser/editor-lib.mjs` (SHA-256 `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/ and node proof/growth/2026-10-31-c12-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/layers.json, browser/layers.out.txt, browser/isolate.json, browser/isolate.out.txt).

## Comparison with the last run

The evidence JSON equals codex-1's I-10 re-proof (`proof/growth/2026-10-31-i10-reprove-C-06/browser/layers.json and isolate.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 24 captures: 14 byte for byte equal to codex-1's I-10 re-proof captures, 10 differ. The pixel diff puts the differences in the inspector column (a block 192 px wide, x 613 to 804 at tablet and x 1029 to 1250 at desktop: the new closed 'Notes' panel row) or in small spread-out differences (about 300 pixels). tablet 01-isolated-plan.png (14,157 pixels over the page) and 04-rooms-layer.png (10,174) differ over the width of the page (I did not find out why: the layout around the plan is the same in the one I opened). I opened tablet 01-isolated-plan.png: the plan shows only the isolated layer's two walls and the opening, as its check says. The rest were located by the pixel diff and not opened one by one.

## Proposed register wording

C-06 remains verified on code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Drawing layers behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `53d02c46d579c015f1a3f65c85792568cae569a8`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
