# D-07 re-proof (w-editor): title blocks and templates, after the inspector heading change

Run date: 2026-10-30 (local).
Code under test: `2b5a2b9b125d7121592dfb829079545e4f9d400e` on `feature/editor-q07-heading` (clone C:/repos/xray-engine-w-editor), based on the integration tip 9d7f6deb (wave 32). The run recorded a clean source tree and 0 browser errors.
Result: PASS at desktop 1280x800 and tablet 834x1112 (6 at desktop, 6 at tablet recorded checks).

## Why this re-run

This branch changed ArchitectInspector.tsx (the inspector's heading now names a selected free dimension, wall dimension and arc: it said Design settings). That file is listed by D-07, so the row's proof expired again, days after the re-run at b8b5a4f1e; this is the one re-run of it, with the harness unchanged. The harness works on the drawing sheet and its fields in the Drawing sheets tab, which has its own inspector, so it does not reach the changed code: it shows the sheet, the title block and their PDFs are exactly as they were. The changed behaviour is proved in the browser by proof/growth/2026-10-30-q07-heading/.

## Harness and evidence

The browser harness is copied unchanged from `proof/growth/2026-10-30-w-editor-reprove-D-07/browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`); `cmp` finds it byte for byte equal to that copy (and so to wave 13's). It drives the title block in the real Sheets panel: the typed name, address and revision B update it ("A-101 / REV B / A3"); a 145 character name and a 278 character address are shortened with an ellipsis and end before the sheet number; the A3 PDF carries "A-101 | REV B | A3" and the shortened text; on A1 the full text fits and the PDF reads "A-101 | REV B | A1"; the values persist after a reload.

Command: `node proof/growth/2026-10-30-w-editor-reprove-D-07-c/browser/d07-title-blocks.mjs http://127.0.0.1:8127/` (this clone's own vite dev server on port 8127, started on the clean tree, headless Chrome with its temp folder inside the clone, tracked tree clean). Console output: `browser/d07-title-blocks.log`. JSON: `browser/d07-title-blocks.json`.

## Comparison with the last run

The evidence JSON equals the previous run's (`proof/growth/2026-10-30-w-editor-reprove-D-07/browser/d07-title-blocks.json`) with times, host, ports, commits, hashes and dates dropped: no difference. All 10 captures differ from the previous run's only in a strip of 464 pixels (desktop) and 742 pixels (tablet) at the bottom left, 8 pixels high: the diagnostics bar now reads "Report a problem" (another chat's work merged since). I opened desktop 02-long-values-a3 (name and address end in an ellipsis before "A-101 / REV B / A3", "Report a problem" bottom left) and tablet 05-after-reload (REV B kept, the title block "A-101 / REV B / A3").

## Proposed register wording

D-07 remains verified on code commit `2b5a2b9b125d7121592dfb829079545e4f9d400e`. The title block takes the typed name, address and revision, shortens a long name and address with an ellipsis before the sheet number, and the A3 and A1 PDFs carry it; the studio's inspector heads a selected free dimension, wall dimension and arc by name.

Pin: Code commit `2b5a2b9b125d7121592dfb829079545e4f9d400e`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-30-w-editor-reprove-D-07-c/README.md`. New behaviour: `proof/growth/2026-10-30-q07-heading/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
