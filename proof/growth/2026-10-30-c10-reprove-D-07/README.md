# D-07 re-proof (w-editor): title blocks and templates, after the C-10 blocks work

Run date: 2026-10-30 (local).
Code under test: `62a6a4e97be844ee75f72426f9604e686752682a` on `feature/editor-blocks-parameters` (clone C:/repos/xray-engine-w-editor), based on the integration tip ec38ebd80 (wave 34). The runs recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (d07-title-blocks.mjs: 6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed ArchitectInspector.tsx (the right-hand inspector mounts the two parts of the Blocks section and names a selected block). A file D-07 lists changed, so the row's proof expired; this is the one re-run of it, with the harness unchanged. The harness drives the sheet's title block and its PDFs, which this branch does not change: it shows they are exactly as they were.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-07-d/browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`); byte for byte equal to that copy. It drives the title block in the real Sheets panel: the typed name, address and revision B update it ("A-101 / REV B / A3"); a 145 character name and a 278 character address are shortened with an ellipsis and end before the sheet number; the A3 PDF carries "A-101 | REV B | A3" and the shortened text; on A1 the full text fits; the values persist after a reload.

Command: `node proof/growth/2026-10-30-c10-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, headless Chrome, tracked tree clean). Console output is in `browser/`. The JSON records the full code commit, a clean source tree, both viewports, the checks and the screenshots.

## Comparison with the last run

The evidence JSON equals the previous run's (`2026-10-30-w-editor-reprove-D-07-d`) with times, host, node version, ports, commits, hashes, random ids and dates dropped: no difference. 5 of 10 captures are byte for byte equal to the previous run's; 5 differ. The 5 that differ are the five desktop captures, each by the same 221 scattered pixels (under 0.03 percent): no layout change.

All 10 captures are in `runs/`. I opened and read the previous run's captures (desktop 02-long-values-a3 and tablet 05-after-reload) at the delivery before; these are byte-equal to them.

## Proposed register wording

D-07 remains verified on code commit `62a6a4e97be844ee75f72426f9604e686752682a`. The title block takes the typed name, address and revision, shortens a long name and address with an ellipsis before the sheet number, and the A3 and A1 PDFs carry it; unchanged by the C-10 blocks work.

Pin: Code commit `62a6a4e97be844ee75f72426f9604e686752682a`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-30-c10-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-30-c10-blocks/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
