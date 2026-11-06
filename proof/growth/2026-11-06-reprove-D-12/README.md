# D-12 re-proof (w-editor): cross-sheet references, after the Undo label "change constraints" (editingFeedback.ts)

Run date: 2026-11-06 (local).
Code under test: the working tree of `feature/editor-c11-relations` (clone C:/repos/xray-engine-w-editor) at `67987a4e12287f42fd0df3fd5b15dd87996a9c9a` (C-11 wall relations `f3eae3308` and the one-line label change `67987a4e1` on the integration tip `57bd60b95`, wave 80); `git status -- src` was empty while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112 for all three harnesses: the end-to-end journey 15 of 15 checks at each size, the PDF readers 13 checks (pdf.js viewer) and 10 checks (Chrome's own viewer) at each size, the undo-move journey 8 of 8 at each size.
Nothing here ticks a row or claims approval. Jev review is pending.

## Why this re-run

`node scripts/proof-expiry.mjs --register` on this tip reports D-12 as the one verified row that expires: "D-12 expired, changed since 9a33dc44: src/studio/architect/editingFeedback.ts". The register row lists `editingFeedback.ts` because it holds the Undo names of the row's steps ("change cross-sheet references", "change callouts", "change sheet layout and callouts"). This work added one line to that file (a step in which only a constraint changed is named "change constraints"). The other 72 ticked rows outside the pricing package, and the other 23 verified rows, are current: 0 further rows expire. (The chief's note expected C-14 to list the file; it does not. C-14 was re-run anyway: `proof/growth/2026-11-06-reprove-C-14/README.md`.)

## Harnesses and evidence

Three harnesses, each copied unchanged from the package that holds it (compared with cmp: equal) into `browser/` here; each derives its output folder from its own location:

- `browser/d12-end-to-end.mjs` from `proof/growth/2026-11-04-d12-end-to-end/browser/` (SHA-256 starts `df4519114e0e355f`): the app journey, R1 issued, the design changed, R2 issued, the pinned callout drawn SUPERSEDED, a click opening R1, the issue-set PDF exported to `runs/<viewport>/issue-set-R2.pdf`. Output `browser/e2e.out.txt`, `browser/e2e.json`.
- `browser/reader-links.mjs` from the same package (SHA-256 starts `97345b8ca388a0f4`): the PDF the journey exported, opened in the pdf.js viewer and in Chrome's own PDF viewer, a real click on the link. Output `browser/reader-links.out.txt`, `browser/reader-links.json`, captures in `runs-reader/`. The tampered run (`--tampered`) and the red runs were not repeated: this is the unchanged green re-run, as for the other re-proofs.
- `browser/undo-move.mjs` from `proof/growth/2026-10-31-d12-remaining/browser/` (SHA-256 starts `1af91fa8588e5105`): the one-time move of older references into the design and the Undo that takes it back, which reads the Undo button's name ("Undo: change cross-sheet references"), so it reaches the label code. Output `browser/undo-move.out.txt`, `browser/undo-move.json`.

Commands, against this clone's own vite dev server on port 8127 (running throughout; it reloads on file changes), headless Chromium and the installed Chrome, TEMP inside the session's scratch folder: `node proof/growth/2026-11-06-reprove-D-12/browser/d12-end-to-end.mjs http://127.0.0.1:8127/`, then `node .../reader-links.mjs`, then `node .../undo-move.mjs http://127.0.0.1:8127/`.

## What the harnesses reach of the changed code

`describeArchitectChange` runs on every step of all three journeys, and the undo-move journey reads its answer for the D-12 step ("change cross-sheet references"), which comes before the new line in the same block of the function. The new line itself (a step where only a constraint changed) is not reached: no D-12 design has a constraint. So this run shows that the D-12 names are as they were; the new name is read in `src/studio/architect/changeConstraintsLabel.test.ts` in the same delivery.

## Comparison with the earlier runs

Each evidence file compared with the package that last held it, with times, host, random ids and floating point noise taken out (`node_modules/.cache/normalised-compare.mjs`):

- `e2e.json` against `2026-11-04-d12-end-to-end/browser/e2e.json`: no difference.
- `undo-move.json` against `2026-10-31-d12-remaining/browser/undo-move.json`: no difference.
- `reader-links.json` against `2026-11-04-d12-end-to-end/browser/reader-links.json`: the only differences are the viewer's version, `155.0.8059.82` then and `157.0.8103.38` now (the installed Chrome was updated), in four places. Everything the readers checked held the same (13 and 10 checks).

Captures: the end-to-end journey's 12 captures are byte for byte equal to the 2026-11-04 run's (by SHA-256); the two undo-move captures (`01-after-undo-and-reload.png` at each size) differ from the 2026-10-31 run's in 151,999 and 205,779 pixels spread over the whole page, which is five days of changes to the workspace's chrome (I did not open the old ones); the four captures of Chrome's viewer differ from the last run's, as its version changed.

## Pictures

`runs/desktop-1280x800`, `runs/tablet-834x1112`, `runs-reader/desktop-1280x800`, `runs-reader/tablet-834x1112`. I opened: desktop `03-r1-opened-by-click.png` (S-002 / REV A / A3 with the SUPERSEDED watermark across the issued R1, not the live sheet), desktop `runs-reader/c2-chrome-viewer-after-click.png` (Chrome's own PDF viewer on page 3 of 3 after a real click on the link, page 3 selected in its thumbnails) and desktop `01-after-undo-and-reload.png` (the Cross-sheet references section after the Undo and the reload: "No references from this sheet yet", the Add reference form). Also filed in the library under D/D-12/2026-11-06: 6 captures (the two undo-move captures and the four of Chrome's viewer); the other 12 are already in the library by SHA-256 and were skipped.

## Proposed register wording (the chief decides)

D-12 remains verified on code commit `67987a4e12287f42fd0df3fd5b15dd87996a9c9a`. Re-run 2026-11-06 (w-editor) after one line was added to `editingFeedback.ts` (a step in which only a constraint changed is named "change constraints"): the three harnesses unchanged, PASS at desktop 1280x800 and tablet 834x1112 (the end-to-end journey 15 of 15 per size, pdf.js viewer 13 and Chrome's viewer 10 checks per size, undo-move 8 of 8 per size); the evidence of the journeys equals the earlier runs' and the readers' differs only in the Chrome version (now 157.0.8103.38). The new line is not reached by these journeys.

Pin: Code commit `67987a4e12287f42fd0df3fd5b15dd87996a9c9a`. Code: `src/studio/architect/sheetCallouts.ts`; `src/studio/architect/sheetCalloutPlacements.ts`; `src/studio/architect/sheetCalloutGeometry.ts`; `src/studio/architect/useSheetCallouts.ts`; `src/studio/architect/SheetCalloutPlacer.tsx`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/SheetReferences.tsx`; `src/studio/architect/sheets.ts`; `src/studio/architect/editingFeedback.ts`; `src/studio/architect/sheetCalloutSpacing.ts`; `src/studio/architect/sheetCalloutSpacing.test.ts`; `src/studio/architect/sheetReferenceRules.ts`; `src/studio/architect/sheetDetailTargets.ts`; `src/studio/architect/sheetReferenceSchema.ts`; `src/studio/architect/sheetSectionTarget.css`. Re-proof: `proof/growth/2026-11-06-reprove-D-12/README.md`. Earlier proof: `proof/growth/2026-10-22-d12-cross-sheet-references/steps/D-12.md`; `proof/growth/2026-11-04-d12-end-to-end/README.md`.

## Limits

A headless development-browser proof on one synthetic design at two sizes; links followed in pdf.js and Chrome's built-in viewer only (not Acrobat, Preview, Edge, Firefox or a phone reader); no paper print; the red and tampered runs were not repeated. It does not reach the new Undo name. It makes no production, native or hardware claim. Jev review is pending and nothing here claims approval.
