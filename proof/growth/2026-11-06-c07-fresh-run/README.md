# C-07 fresh run at the wave 75 tip: the whole sentence, in the browser, on the richer design

Row C-07, Selection and properties: "Window/crossing selection and batch edits affect intended objects only." The chief's order of 2026-11-06: the 2026-10-29 journey is stale against the tip (the selection files changed under it many times), so run it again unchanged at the post-wave-75 tip, extend a journey to the richer design for a batch edit and a batch delete in the browser with real clicks, and pin the README to the tip it ran on. **No source file was changed**; the tip's own gates are the chief's wave 75 gates. Synthetic fixtures only. Jev review is pending and nothing here claims approval.

**Run on tip `482fceca98b60a2dfebdee818101e5142b1fcbdf`** (integration, wave 75: the roof branch and the C-08 update merged), headless Chromium on my own dev server, at desktop 1280x800 and tablet 834x1112, real pointer and keyboard events.

## Why a fresh run: what has changed under the 10-29 journey

Commits that touched each file after the last 10-29 code commit `85e975b61`: `selection.ts` 4, `batchEdit.ts` 8, `ArchitectWorkspace.tsx` 11, `ArchitectInspector.tsx` 12; `MultiSelectionPanel.tsx` and `AffectedItemsPreview.tsx` none. The 10-29 evidence is pinned to `76d66abd0`, which the journey never ran on again.

## (1) The unchanged 10-29 harness at the tip

- `browser/selection-batch.mjs` is a byte-identical copy of `proof/growth/2026-10-29-selection-batch/browser/selection-batch.mjs`: SHA-256 `e98df88f72a785a841b82c217a7d0e849e97ec97a94f5140fff04bb09a9abc17` for both, and `fc /b` reports no differences.
- Result `browser/selection-batch.json` (output `browser/selection-batch.out.txt`): **PASS**, evidence commit `482fceca9`, no source change under the run, no browser errors. Desktop: marquee 18, batch 18, delete 8, heading 3 checks; tablet: marquee 18, batch 18, delete 8, heading 3. 94 checks.
- Compared with the 10-29 `selection-batch.json` by `browser/compare-with-10-29.mjs` (output `browser/compare-with-10-29.txt`): for every viewport and scenario the same number of checks, the same check ids in the same order, and every one held. The detail texts differ only in the per-run object ids that the preview prints (the first eight hex digits of each id): the preview wording is identical.
- All twelve captures in `runs/` (`01-window-in-progress` to `06-design-objects-heading`, desktop and tablet) were opened and read, and show what the 10-29 README described: the dashed or solid marquee, "14 objects selected" with the fields they share and "Walls (4)", the batch preview card "Set Wall height mm to 3000 on 2 walls ... 2 items will change. Nothing has changed yet." with Apply and Cancel, "Select all of a kind" open with the three openings selected and Opening width "mixed", the delete preview "Delete 2 walls, 1 opening, 1 room tag ... 5 items" listing the dimension that goes with its wall, and "Design objects (20)". The tablet toolbar in `04-mixed-values` reads "Undo: replace design" and "Redo: edit 2 walls", as in 10-29. New since 10-29 and harmless to it: an "Alteration schedule" card above the inspector.

## (2) The richer-design journey (new): `browser/c07-rich-batch.mjs`

The rich design of `richDesign.fixture.ts` (three layers, one hidden and one locked with an object each, curves, a block inserted twice, notes, an attached and a loose free dimension, an issued set at revision A and a saved alteration draft) is put into the saved record from the app's own fixture module, the page is loaded again from it, and the drawing studio is driven by real drags, clicks and keys. Every expected set is worked out in the harness from the stored records, not read from the app's helpers. Four scenarios, each in a browser context of its own; **green, `browser/c07-rich-batch.json` and `browser/c07-rich-batch.out.txt`: 28 checks at each size, 56 in all, no browser errors, 8 captures in `runs/` (`rich-01` to `rich-04`)**.

| Scenario | What the screen is made to show | Checks |
|---|---|---|
| `edit` | The design with a second building outside the window. A window drag round the first building takes its five walls and what is round it and none of the second building's. The batch Wall height field shows 2700 (not mixed); set to 3000 it previews exactly the first building's five walls (the second building's four are not listed), counts five, says "Nothing has changed yet" and saves nothing; Cancel changes nothing; Apply sets those five to 3000 and the second building's four stay at 2700; every other list, the issued set, the saved draft and the layers are as they were, and each wall differs only by its height; one saved change, Undo is named "Undo: edit 5 walls", and one Undo gives the design back | 10 |
| `delete` | Select all walls, then Delete. The preview lists the five walls and what they host and carry that nobody selected: three openings, four hosted dimensions and the free dimension attached to their ends, 13 in all (the set is worked out in the harness from the stored openings, dimensions and free-dimension anchors). Cancel changes nothing. Delete removes exactly those 13: every other object of every list is still there and byte for byte as it was, the hidden and locked polylines included, and so are the issued set, the saved draft and the layers; one saved change; one Undo brings back all 13 | 9 |
| `locked` | A window drag round the building, then the locked polyline far away added with shift: Delete is previewed with the design's own refusal naming the layer ("Polyline is on the locked layer "Frozen", so it cannot be deleted. Unlock the layer first."), the Delete button is disabled and nothing was saved; after Cancel all five walls, the openings and the locked polyline are still there and the saved design is byte for byte what it was: no partial delete | 4 |
| `hidden` | The hidden polyline is moved inside the window. The window takes the two visible polylines and not the hidden one; the delete preview does not list it (24 items, not 25); after the delete it is still there, unchanged, and so are the issued set, the saved draft and the layers; one Undo gives the design back | 5 |

**Expected red, one deliberate break per layer** (`browser/c07-rich-batch.red.json`, `browser/c07-rich-batch.red.out.txt`; each put in once and restored byte for byte, at both sizes; every one caught):

| Layer | Break | Checks held | What failed |
|---|---|---|---|
| selection | what is on a hidden layer is drawn (`drawing.ts`), so a window takes it | 2 of 5 | the window selects 3 polylines; the delete preview lists the hidden one (25 items); it is gone after the delete |
| batch edit | the field is set on every object of the kind (`batchEdit.ts`) | 6 of 10 | the preview lists nine walls; Apply sets all nine to 3000; Undo is named "edit 9 walls" |
| batch delete | a deleted wall leaves the openings it hosts (`batchEdit.ts`) | 4 of 6 | the preview lists 10 items, not 13; the design refuses the draft and the Delete button cannot be clicked |
| lock | a change to a locked object is never a violation (`drawingLayers.ts`) | 2 of 4 | Delete is previewed with no refusal and the Delete button is enabled |

All eight new captures were opened and read: the edit preview (the plan shows both buildings and the preview card lists Wall 1 to Wall 5 only, 3D shows both under the one roof), the delete preview ("Delete 5 walls ... 13 items will change"), the locked refusal (the red alert naming "Frozen" and the greyed Delete) and the hidden case (24 items), at both sizes.

## (3) What this says about C-07's sentence

| Part of the sentence | Shown by |
|---|---|
| A window takes what the plan draws wholly inside the rectangle, a crossing what touches it; add and toggle; Select all of a kind | the unchanged 10-29 journey at the tip (marquee, 18 checks at each size, identical to 10-29); on the richer design a window drag takes exactly the intended set (the `edit`, `locked` and `hidden` scenarios read the status line) |
| Nothing hidden is taken | the `hidden` scenario in the browser (a hidden polyline inside the window), red when the hidden filter is removed |
| A locked object can be selected but no batch touches it | the `locked` scenario in the browser: the refusal names the layer, no partial delete, red when the lock rule is removed |
| A batch edit changes the selected objects and nothing else, and shows what it will change first | the unchanged 10-29 batch scenario (18 checks at each size) and the `edit` scenario on the richer design with a second building outside the window, red when the edit ignores the selection |
| A batch delete lists what depends on the selection and removes exactly that | the unchanged 10-29 delete scenario and the `delete` scenario on the richer design (13 listed and removed, nothing else touched), red when a hosted opening is left |

I propose C-07 for a tick on this. Stated limits that are not in the sentence: roofs are not drawn on the plan so no rectangle takes one (a roof now goes with its walls in move, rotate, scale and copy; whether Delete should carry it is an owner decision and is on the chief's list); a selection is of one level at a time; the 3D highlight of a multiple selection and the takeoff side are not done; only the fields in `BATCH_FIELDS` can be set for several objects at once.

## What I ran

On `482fceca9` with no source change: `node proof/growth/2026-11-06-c07-fresh-run/browser/selection-batch.mjs http://127.0.0.1:8127/`, then `c07-rich-batch.mjs` green and with `--expect-red`, then `compare-with-10-29.mjs`, one after another on one dev server (port 8127, mine), with `walk-lib.mjs` (2026-10-25-r01) and `editor-lib.mjs` (2026-10-30-c06) unchanged. The red runs put one break in `drawing.ts`, `batchEdit.ts` (twice) and `drawingLayers.ts` and restored each byte for byte (`git status` clean afterwards).

## What I read

Every capture: the 12 of the unchanged harness and the 8 of the new journey (all opened). Their numbers are also in the result files. The evidence files record commit `482fceca9` with no source change for the green runs.

## What I relied on

The stored design in localStorage as the thing read back; the harness's own expected sets (worked out from stored records); the 10-29 evidence file as the reference for ids and counts.

## Limits

- Crossing, shift and control selection on the richer design are shown by the unchanged 10-29 journey on the labelled demonstration and at unit level on the richer design (`selectionBatchRich.test.ts`, merged in wave 75 with its suite); the new browser journey uses window drags and Select all.
- The batch edit run on the richer design sets wall height only; opening width (with its "mixed" value and refusal) is the 10-29 batch scenario; the other fields in `BATCH_FIELDS` were not run in the browser. A locked object cannot be reached by a batch edit (no batch field exists for polylines), so the lock layer is shown through delete.
- The hidden polyline is moved inside the window in the saved record by a line in the harness (from the fixture module) before the page is loaded.
- The 10-29 `--expect-red` mode (against the previous workspace files) was not re-run; the new red runs put one break in each layer instead. The 10-29 red result stays in its own folder.
- Undo is compared apart from the revision counters it advances; everything else is byte for byte.
- Delete-carries-roof is not decided here. Selection of one level; no 3D highlight of a multiple selection; the takeoff side is not mounted.

## Self-walk

The journeys are the walk: window, Select all, Delete, the batch field, Apply, Cancel, Undo, shift-click on the locked object, with real input at both sizes. Not walked: a crossing or a control-click on the richer design in the browser, a design with two levels, a reload while a preview is open.

## Proposed wording (the register is not edited here)

C-07, for a tick: "Window and crossing selection and batch edits affect intended objects only. On the labelled demonstration (2026-10-29 journey, re-run unchanged on the wave 75 tip: 94 checks, the same ids and counts) and on a richer design (hidden and locked layers, curves, blocks, notes, free dimensions, an issued set, a saved alteration draft) at desktop 1280x800 and tablet 834x1112 in headless Chromium: a window and a crossing take what is drawn and not what is hidden; a locked object can be selected but a batch that holds one is refused in words naming the layer with no partial delete; a batch edit lists exactly the selected objects before it applies and changes nothing else; a batch delete lists what depends on the selection and removes exactly that; one Undo reverses each; red runs for the selection, batch edit, batch delete and lock layers. Not in the sentence and stated: roofs are not drawn on the plan (a roof goes with its walls in move, rotate, scale and copy, not in delete), a selection is of one level, the 3D highlight of a multiple selection and the takeoff side are not done, only the fields in BATCH_FIELDS are editable together."

Pin: Code commit `482fceca98b60a2dfebdee818101e5142b1fcbdf`. Code: `src/studio/architect/selection.ts`; `src/studio/architect/batchEdit.ts`; `src/studio/architect/MultiSelectionPanel.tsx`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/AffectedItemsPreview.tsx`; `src/studio/architect/drawing.ts`; `src/studio/architect/drawingLayers.ts`; `src/studio/architect/richDesign.fixture.ts`. Re-proof: proof/growth/2026-11-06-c07-fresh-run/README.md.
