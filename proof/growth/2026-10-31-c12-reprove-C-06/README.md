# C-06 re-proof (w-editor): drawing layers, after the C-12 placed notes

Run date: 2026-10-31 (local).
Code under test: `a1ae387ec28231681b980eec1570db93e80df3f3` on `feature/editor-c12-notes` (clone C:/repos/xray-engine-w-editor): the C-12 (a) code commit `b361f04ad` merged with the integration tip `8584a22a5` (wave 43). The run recorded a clean source tree (`source.changes` empty).
Result: PASS at desktop 1280x800 and tablet 834x1112: layers.mjs 128 checks over both sizes (64 each) and isolate.mjs 54 (27 each), 0 failed, 0 browser errors.

## Why this re-run

C-12 (a) changed model.ts, drawing.ts, selection.ts and drawingLayers.ts (the notes collection joins the objects a layer can hold), so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10 and D-07 expired, 52 of 56 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-c01-reprove-C-06/browser/` (each file compared with cmp: equal): `browser/layers.mjs` (SHA-256 `a7526466c27e9340dc1aee253292a84c5e5dc9c2646ef149a7036ec45ba288c7`), `browser/isolate.mjs` (SHA-256 `6be1a73dfbab573e407ab0f5b111ae569096bae1c19146605580052e6d0c45cf`), `browser/editor-lib.mjs` (SHA-256 `086646fd016bcc227898248f9c7ea0279ec821075f7a4881ed214c1c96425aad`). Command, against this clone's own vite dev server on port 8127, headless Chromium, TEMP inside the clone: `node proof/growth/2026-10-31-c12-reprove-C-06/browser/layers.mjs http://127.0.0.1:8127/ and node proof/growth/2026-10-31-c12-reprove-C-06/browser/isolate.mjs http://127.0.0.1:8127/`. Console output and evidence JSON in `browser/` (browser/layers.json, browser/layers.out.txt, browser/isolate.json, browser/isolate.out.txt).

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-31-c01-reprove-C-06/browser/layers.json and isolate.json`) with times, host, node version, ports, commits, hashes, random ids, dates and file byte counts dropped (node_modules/.cache/compare-evidence.mjs): no difference. Captures: 24 captures: 6 byte for byte equal to the previous run's, 18 differ. The pixel diff puts most differences in the inspector column (a block 192 px wide: the new closed 'Notes' panel row) or are small (under about four hundred pixels, spread over the page). Three differ widely because the page is laid out differently: at desktop 05-delete-refused.png and at tablet 05-delete-refused.png and 01-isolated-plan.png the top bar has one more tab, 'BCF issues', than the previous run's captures, and at tablet the level select and + Level button wrap onto the next line. The BCF issues tab came with wave 43 (codex-1), not with this change. I opened tablet 05-delete-refused.png (new and previous), tablet 01-isolated-plan.png and desktop 05-delete-refused.png: each shows what its check names (the refusal 'Unlock it first.', the isolated layer's walls and nothing else) and the layout differences above. The rest were located by the pixel diff and not opened one by one.

## Proposed register wording

C-06 remains verified on code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Drawing layers behave as before; C-12 (a) adds placed notes, which this row does not cover.

Pin: Code commit `a1ae387ec28231681b980eec1570db93e80df3f3`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Re-proof: `proof/growth/2026-10-31-c12-reprove-C-06/README.md`. New behaviour: `proof/growth/2026-10-31-c12-notes-entity/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
