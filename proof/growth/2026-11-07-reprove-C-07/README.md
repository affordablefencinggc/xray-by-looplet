# C-07 re-proof (w-editor): Selection and properties, after the batch edit and batch delete previews began to name every object by where it is (U-10 naming)

Run date: 2026-11-07 (local). Row C-07: "Window/crossing selection and batch edits affect intended objects only."
Code under test: `feature/editor-u10-naming` (clone C:/repos/xray-engine-w-editor) at the fix commit `26c7ed55ff9e90d2089056981e209b698aabb269`, on the integration tip `c79f8ba3b` (wave 91) merged at `7bc8975ac`; `git status -- src` was empty while the harnesses ran (each evidence file records the commit and the source status). Headless Chromium on this clone's own dev server (port 8127, restarted after the merge), desktop 1280x800 and tablet 834x1112, real pointer and keyboard events.
Result: **PASS with the two UNCHANGED harnesses** (byte-identical copies, no derived copy was needed): `selection-batch.mjs` 94 checks (marquee 18, batch 18, delete 8, heading 3 at each size), `c07-rich-batch.mjs` 56 checks (edit 10, delete 9, locked 4, hidden 5 at each size), 0 browser errors, every check held.
Nothing here ticks a row or claims approval. Jev review is pending. Synthetic designs only.

## Why this re-run

`node scripts/proof-expiry.mjs --register` on the fix commit reports "C-07 expired, changed since 482fceca: src/studio/architect/MultiSelectionPanel.tsx". The package method (`proof/growth/2026-10-22-az-pricing-rows/rows.mjs`) names none of the changed files. (C-06 and C-10 are expired by the earlier U-10 build `545925f1b` and re-proved on integration since wave 92.)

## What changed in the code this row lists

`MultiSelectionPanel.tsx` only, one call: the preview of a batch edit and of a batch delete is passed through `namePreview` (new module `src/studio/architect/affectedNames.ts`, which this row does not list). Every object in the card is now named by where it is: a reference circle or a curve by its centre and radius, a line or a free dimension by its two ends, a polyline or a spline by its point count and first point, a dimension by its wall and offset, a block instance by where it is inserted, a note by its words and place. Walls, openings, slabs, roofs and room tags keep their own names. Ids, effects, details, the notes, the design's refusal and the draft are the preview's own, so Apply commits exactly what it committed before. The other files the row lists (`selection.ts`, `batchEdit.ts`, `ArchitectWorkspace.tsx`, `ArchitectInspector.tsx`, `AffectedItemsPreview.tsx`, `drawing.ts`, `drawingLayers.ts`, `richDesign.fixture.ts`) are untouched.

## (1) The unchanged 10-29 harness on the fix commit

- `browser/selection-batch.mjs` is a byte-identical copy of `proof/growth/2026-10-29-selection-batch/browser/selection-batch.mjs` and of the 2026-11-06 copy (`cmp` equal; SHA-256 `e98df88f72a785a841b82c217a7d0e849e97ec97a94f5140fff04bb09a9abc17`).
- Result `browser/selection-batch.json` (output `browser/selection-batch.out.txt`): PASS, evidence commit `26c7ed55f`, no browser errors; 47 checks per size, 94 in all.
- Compared with the 2026-10-29 evidence by the unchanged `browser/compare-with-10-29.mjs` (output `browser/compare-with-10-29.txt`): for every viewport and scenario the same number of checks, the same check ids in the same order, every one held ("SAME"). That script also counts detail texts that differ: 5 per size, which are the per-run ids that the preview card prints. Compared with the 2026-11-06 run with the per-run ids (8 hex digits) taken out: **0 detail texts differ**.

## (2) The unchanged richer-design harness on the fix commit

- `browser/c07-rich-batch.mjs`: byte-identical copy of `proof/growth/2026-11-06-c07-fresh-run/browser/c07-rich-batch.mjs` (SHA-256 `7867e7cfa3d6cb5fd90c6311f43ad4ad9d3046ec64e97203d4e6b4c660b9e5d2`). Result `browser/c07-rich-batch.json` (output `browser/c07-rich-batch.out.txt`): **PASS**, 56 checks (28 per size), 0 browser errors.
- Compared with the 2026-11-06 evidence check by check (script `detail-diff`, per-run ids taken out): the same 56 check names in the same order, every outcome the same. **Exactly one check's printed detail text differs, at each size (2 in all): the locked-layer delete preview.** That check ("Delete is previewed with the design's own refusal in words naming the layer") prints the card, and the card now reads
  - before (25 rows; the 12 rows of polylines, the spline, blocks, dimensions and free dimensions named their object by its kind only and the two notes by their words only): `Polyline removed` x3, `Spline removed`, `Block Marker removed` x2, `Dimension removed` x4, `Free dimension removed` x2, `Note Check on site removed`, `Note Bin store removed`;
  - now: `Polyline of 3 points from 500, -1500 removed`, `Polyline of 4 points from 10, 6500 removed`, `Polyline of 3 points from 30000, 3000 removed`, `Spline of 6 control points from 5000, 6500 removed`, `Block Marker at 6400, -1800 removed`, `Block Marker at 8200, -1800 removed`, `Dimension of Wall 1, offset -650 removed` (and Wall 2, 3, 4), `Free dimension from 0, 0 to 9000, 0 removed`, `Free dimension from 500, -2300 to 3500, -2300 removed`, `Note Check on site at 3000, 7600 removed`, `Note Bin store at 1200, -1000 removed`.
  That is the intended change, said plainly: **neither harness asserts those words** (both compare the listed objects by id and count), so they pass unchanged; the new words are asserted by the naming journey (`proof/growth/2026-11-07-u10-naming/`, 60 checks, 7 breaks caught at both sizes) and by the unit suite (`affectedNames.test.ts`, 24 breaks caught).

## Pictures

20 captures in `runs/` (`01` to `06` and `rich-01` to `rich-04`, at desktop and at tablet); 2 are byte for byte equal to the 2026-11-06 run's, 18 differ (the workspace chrome has moved on in the day since, and the cards now carry the new names; I did not take pixel diffs of all of them). I opened these four:
- desktop `03-batch-preview.png`: "Set Wall height mm to 3000 on 2 walls", "2 items will change. Nothing has changed yet.", Wall 2 and Wall 5 each "height 2700 -> 3000", Apply and Cancel (walls keep their own names).
- tablet `05-delete-preview.png`: "Delete 2 walls, 1 opening, 1 room tag", 5 items: Wall 2, Wall 5, D02, WORKSHOP and **"Dimension of Wall 2, offset -650 removed"** (the dependent dimension; it read "Dimension removed" before).
- desktop `rich-02-delete-preview.png`: "Delete 5 walls", "13 items will change. Nothing has changed yet.", the five walls, D01, W01, D02 and, at the bottom of the card's own scroll, "Dimension of Wall 1 ..."; the 3D view shows the roof still standing (Delete does not carry a roof: the owner decision recorded in the row).
- tablet `rich-03-locked-delete-refused.png`: the title lists "5 walls, 3 openings, 1 slab, 3 polylines, 1 spline, 2 blocks, 2 room tags, 4 dimensions, 2 free dimensions, 2 notes, 1 section line", "25 items will change. Nothing has changed yet.", the red sentence naming the layer ("Polyline is on the locked layer "Frozen", so it cannot be deleted. Unlock the layer first.") and the Delete button greyed.

## What I ran, read and relied on

Ran: `selection-batch.mjs` and `compare-with-10-29.mjs`, `c07-rich-batch.mjs`, the evidence comparisons above, `proof-expiry --register`.
Read: the row C-07 (its Verified update and its Pin), `proof/growth/2026-11-06-c07-fresh-run/README.md`, the four captures named above.
Relied on: the harnesses and the fixtures as they were; the page's own modules.

## Limits

- The expected-red modes were not re-run: the four breaks of the 2026-11-06 package are of `drawing.ts`, `batchEdit.ts` and `drawingLayers.ts`, which this fix does not touch, and the 10-29 red mode ran against the previous workspace. The red evidence for what changed is in the naming package and the unit break runner.
- The words the preview now shows are not asserted by these two harnesses (above); they are asserted elsewhere.
- Everything else in the row's Limits stands: crossing, shift and control selection on the richer design are unit level; the richer batch edit sets wall height only; a selection is of one level; no 3D highlight of a multiple selection and no takeoff side; Delete does not carry a roof; synthetic fixtures only, headless Chromium at two sizes, development server; no production, native or hardware claim. Jev review is pending.
- Gates for the fix commit (tsc, the full source test runner, the build, the planning suites) are in `proof/growth/2026-11-07-u10-naming/README.md`.

Proposed register wording (the chief decides): C-07 remains verified on code commit `26c7ed55`. Its behaviour is unchanged apart from one thing the U-10 naming work added: **the batch edit and batch delete previews now name every object by where it is** (a dimension by its wall and offset, a circle by its centre and radius, and so on) instead of by its kind. Re-proof 2026-11-07 (w-editor): the two harnesses are the UNCHANGED ones (byte-identical copies, SHA-256 `e98df88f` and `7867e7cf`), run on the fix commit at desktop 1280x800 and tablet 834x1112: 94 and 56 checks, 0 browser errors, the same check ids in the same order with the same outcomes as before; the only evidence text that differs is the card the locked-layer delete check prints (it lists the polylines, the spline and the block by where they are).

Pin: Code commit `26c7ed55ff9e90d2089056981e209b698aabb269`. Code: `src/studio/architect/selection.ts`; `src/studio/architect/batchEdit.ts`; `src/studio/architect/MultiSelectionPanel.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/AffectedItemsPreview.tsx`; `src/studio/architect/drawing.ts`; `src/studio/architect/drawingLayers.ts`; `src/studio/architect/richDesign.fixture.ts`. Re-proof: `proof/growth/2026-11-07-reprove-C-07/README.md`.
