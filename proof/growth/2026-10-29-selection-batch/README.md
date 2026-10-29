# C-07 and U-10: window and crossing selection, add and toggle, Select all of a kind, batch edit and batch delete that show what they will change first

Rows: C-07 Selection and properties and U-10 Bulk operations and multi-selection, both gap. They stay gap or move to partial on the chief's word; nothing here ticks them. Jev review is pending and nothing here claims approval. No production, native or hardware claim.

Branch `feature/editor-selection` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 3c9f2d913. Commits: 76d66abd0 (the feature), 7691d9964 (the green journey, committed as work in progress), f4a3fe147 (a test for objects drawn in several parts, added because the 17th deliberate break was not caught), 85e975b61 (a one-line change to the style-parity test that matches the source text of `DrawingPrimitives.tsx`), and the proof commit after them. Gates and every number are in `tests/gates.txt`. Order from the chief, 2026-10-29: C-07 with U-10
(a selection module with hit tests for every kind, batch edits showing mixed values, the affected-items preview that the takeoff worker reuses, and the Design objects heading count fixed).

## What was missing (measured on the integration tip)

- A selection was one id. Pressing an object selected it, pressing the empty plan cleared it; a drag did nothing; shift and control were not read; there was no way to take two walls together, or all the walls.
- The inspector edited one object. There was no batch edit and no preview of what any bulk action would change.
- The "Design objects" heading counted walls, openings, slabs and roofs (10 on the demonstration) while the list under it held nine kinds (14 buttons). Grid lines and room tags were not in the list at all, so they could not be picked from it.

## What changed

- `src/studio/architect/selection.ts` (new, pure): what a selection holds (every stored object has a kind, a label and a level), what the plan draws for each id, and which ids a rectangle takes. A **window** (dragged to the right) takes the objects drawn
  wholly inside it; a **crossing** (dragged to the left) takes the objects any part of whose drawing touches it. A boundary touch counts. A crossing takes an outline, not the inside: a rectangle inside a slab that reaches none of its outline takes nothing.
  A room tag is its label's anchor point. Curves are sampled in the direction the plan draws them. **Roofs are not drawn on the plan, so no rectangle takes one**; they are chosen from the list or by Select all.
- `src/studio/architect/ArchitectWorkspace.tsx`: a selection is a list of ids (one object selected is still `selected`, so every single-object screen is unchanged). In the Select tool a press is a click or the start of a marquee, known when the pointer moves
  4 pixels or is released: a click on an object selects it, shift adds and control or command toggles; a click on the empty plan clears the selection; a drag draws the marquee (solid to the right, dashed to the left) and takes a window or a crossing. Escape cancels a marquee
  and clears a selection of several. The status bar says what is selected. **Selection now happens when the pointer is released, not when it is pressed.**
- `src/studio/architect/ArchitectInspector.tsx` and `MultiSelectionPanel.tsx` (new): with several objects selected the inspector shows them by kind with the fields they share (the same fields it edits on one object, `BATCH_FIELDS` in `batchEdit.ts`), an empty box reading "mixed" where
  they differ, Delete, and Clear selection. "Select all of a kind" has one button for each kind on the level (shift adds, control toggles).
- `src/studio/AffectedItemsPreview.tsx` (new, shared): the preview every bulk action shows before it applies: the objects it will change by id and label with what happens to each, a count, "Nothing has changed yet", the design's own refusal in words when it would not accept the
  change (Apply is then off), and Apply and Cancel. The takeoff screens can mount the same component for their bulk edits.
- `src/studio/architect/batchEdit.ts` (new, pure): a batch is built as a draft of the whole design, compared with the design to say what it would change (so a wall deleted lists the openings and dimensions it hosts, which were not selected), validated by the design's own rules, and
  only then committed: one commit, so one Undo ("Undo: edit 2 walls"). The section line is never deleted.
- The Design objects list and its heading both come from `designObjects()`: every stored object (the demonstration: 20; the heading said 10).

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/architect/architect.test.ts` | 56 of 56 pass with the two scope tests; 11 new (6 selection, 5 batch), all red when the code they test is broken |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 17 of 17 turn at least one test red; restored 38/38 |
| Browser, green | `browser/selection-batch.mjs` / `selection-batch.json` | desktop-1280x800 marquee 18, desktop-1280x800 batch 18, desktop-1280x800 delete 8, desktop-1280x800 heading 3, tablet-834x1112 marquee 18, tablet-834x1112 batch 18, tablet-834x1112 delete 8, tablet-834x1112 heading 3 checks; 0 browser errors; commit 76d66abd0. No scenario needed a restart. |
| Browser, red | `browser/selection-batch.red.json` | previous workspace, inspector and primitives: 8 of 8 scenario runs fail a check |
| Expiry | `tests/newly-expired.mjs` / `.txt` | as if 3c9f2d913 were HEAD: R-02 (expired at the branch tip: 15 rows; already expired at 3c9f2d913: 14; newly expired by this branch: 1; tests/newly-expired.txt). Merged into the integration tip e36bd114a (a trial merge on a throwaway branch, clean, never pushed; the register there has re-pinned most rows since 3c9f2d913): R-02, C-03, C-04, C-09, C-14, T-07, T-12, D-07 (expired at the branch tip: 8 rows; already expired at e36bd114a: 0; newly expired by this branch: 8; tests/newly-expired-at-merge.txt). |

### Captures (every one opened and described)

- `runs/desktop-1280x800/01-window-in-progress.png`: the plan with a rectangle being dragged to the right across the right half of the demonstration, the button still down: a solid teal outline with a light teal tint from the top of the workshop room to the bottom wall. Nothing is selected yet: the inspector still reads "Design settings" with "Select all of a kind" closed and the status bar shows only the pointer position. The 3D view beside the plan is unchanged.
- `runs/tablet-834x1112/01-window-in-progress.png`: the same on the stacked tablet layout (the plan above the 3D view): the solid teal window rectangle over the right half of the plan, "Design settings" and a closed "Design objects (20)" in the inspector.
- `runs/desktop-1280x800/02-crossing-selection.png`: after a drag to the left (a dashed orange crossing rectangle) was released over the plan: the inspector heading reads "14 objects selected" with "14 objects selected: 4 walls, 1 opening, 1 slab, 3 grid lines, 1 room tag, 3 dimensions, 1 section line", then the fieldsets "Walls (4)" (Wall height mm 2700) and "Opening (1)" (width 870, height 2100, sill 0). The selected objects are drawn orange on the plan (outer walls, the opening, the grid lines and dimensions) and the status bar repeats "Selected: 4 walls, 1 opening, 1 slab, 3 grid lines, 1 room tag, 3 dimensions, 1 section line".
- `runs/tablet-834x1112/02-crossing-selection.png`: the same selection at tablet size: "14 objects selected" and the same summary line, "Walls (4)", "Opening (1)" and "Slab (1)" (Slab thickness mm 150) below it, the orange outlines on the plan above.
- `runs/desktop-1280x800/03-batch-preview.png`: after a window selection (the status bar says "Selected: 2 walls, 1 opening, 1 room tag") and 3000 typed into Wall height mm: under "Delete 4 selected..." and "Clear selection" the preview card reads "Set Wall height mm to 3000 on 2 walls. 2 items will change. Nothing has changed yet." and lists "Wall 2 height 2700 -> 3000" and "Wall 5 height 2700 -> 3000" (each with its short id) with Apply and Cancel. The plan is unchanged. The room tag fieldset says "No property of these can be set for all of them at once." "Design objects (20)" is closed below.
- `runs/tablet-834x1112/03-batch-preview.png`: the same card at tablet size, with the wall height field showing 3000, the opening and room tag fieldsets above it and the status bar "Selected: 2 walls, 1 opening, 1 room tag".
- `runs/desktop-1280x800/04-mixed-values.png`: "Select all of a kind" open with one button per kind and its count on this level: walls (5), openings (3) (pressed), slabs (1), roofs (1), grid lines (4), room tags (2), dimensions (4), section lines (1). The heading reads "3 objects selected", the three openings are drawn red on the plan, and "Openings (3)" shows Opening width mm, Opening height mm and Sill height mm each reading "mixed" because the three differ. "Delete 3 selected..." and "Clear selection" are below.
- `runs/tablet-834x1112/04-mixed-values.png`: the same at tablet size. The toolbar reads "Undo: replace design" and "Redo: edit 2 walls": the batch edit of the earlier step was applied and undone as one step.
- `runs/desktop-1280x800/05-delete-preview.png`: "Delete 4 selected..." pressed: the card reads "Delete 2 walls, 1 opening, 1 room tag. 5 items will change. Nothing has changed yet." and lists Wall 2, Wall 5, D02, WORKSHOP and Dimension, each "removed" (the dimension is hosted by a wall that was selected; it was not selected itself and is listed because deleting the wall removes it), with Delete and Cancel. The plan still shows every object.
- `runs/tablet-834x1112/05-delete-preview.png`: the same card at tablet size; the plan above it is whole.
- `runs/desktop-1280x800/06-design-objects-heading.png`: "Design objects (20)" open: the list has one button per stored object, Wall 1 to Wall 5, D01, W01, D02, Ground slab, Main roof, Grid A, Grid B, Grid 1, Grid 2, STUDIO and on; the heading count and the list agree (the list is cut at STUDIO by the window).
- `runs/tablet-834x1112/06-design-objects-heading.png`: the whole list at tablet size: 20 buttons, from Wall 1 to Dimension 875ade, including the four grid lines (Grid A, Grid B, Grid 1, Grid 2) and the two room tags (STUDIO, WORKSHOP) that the old list left out.
- `runs-red/<viewport>/red-state-marquee.png`, `red-state-batch.png`, `red-state-delete.png`, `red-state-heading.png` (previous ArchitectWorkspace.tsx, ArchitectInspector.tsx and DrawingPrimitives.tsx put back): the page at the check that failed ("while the pointer is dragged to the right a solid window rectangle is drawn", "the two selected walls share a height, so the field shows it and is not marked mixed", "Delete with four objects selected shows a preview instead of deleting", "the Design objects list holds every stored object of the design"). In each the inspector still reads "Design settings" with no multi-selection panel, no "Select all of a kind" and no preview, and the plan shows no selection. At tablet size the closed list reads "Design objects (10)" where the new code says 20.


## Limits (what this does not show)

- Not the whole of C-07 and U-10: the takeoff side is not mounted (the takeoff view and `store.ts` are w-storage's and w-takeoff's; the component is ready for them); the assistant's batch edit still shows its own card; only the fields in `BATCH_FIELDS` can be set for several objects at once
  (wall height, opening width, height and sill, slab thickness, step and material, roof bearing and eaves, circle and curve radius, dimension offsets); the 3D view highlights only a single selection.
- Roofs cannot be taken by a rectangle (the plan does not draw them); the section line can be taken but not deleted.
- Selection is on one level at a time (the plan shows one level); Select all of a kind is the objects of the level shown, with grid lines and the section line on every level.
- Undo clears the selection (it did before).
- One synthetic design (the labelled demonstration), two window sizes, headless Chromium. A rectangle's expected set is pinned by `architect.test.ts` for the same rectangle; the journey checks that the screen gives it.


## Proposed register wording (not applied)

For C-07 (Selection and properties), gap to partial, if you agree: "On the Design plan a selection is a list of objects: a click selects, shift adds and control toggles, a drag to the right takes what is wholly inside the rectangle (window) and a drag to the left takes what any part of whose drawing it touches (crossing), Select all of a kind takes every object of a kind on the level, and the inspector shows the shared fields of the selected kinds with 'mixed' where they differ. Proved on the labelled demonstration at 1280x800 and 834x1112 with real pointer events, with a red run on the previous workspace. Remaining: roofs are not drawn on the plan so no rectangle takes one; a selection is of one level; the takeoff side and the 3D highlight of a multiple selection are not done."

For U-10 (Bulk operations and multi-selection), gap to partial, if you agree: "On the Design plan a batch edit (wall height, opening width, height and sill, slab thickness, step and material, roof bearing and eaves, circle and curve radius, dimension offsets) and a batch delete show what they will change before anything changes (the objects by label, what happens to each, the count, 'Nothing has changed yet', and the design's own refusal in words when it would not accept the change), apply as one step that one Undo reverses, and never delete the section line. The preview is a shared component. Remaining: the takeoff screens do not mount it yet; the assistant's batch edit still shows its own card."

Code commits 76d66abd0, f4a3fe147 and 85e975b61 (replace with your merge commit). Proof: `proof/growth/2026-10-29-selection-batch/README.md`.


## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`) for the browser commands:

    node --experimental-strip-types --test src/studio/architect/architect.test.ts
    node proof/growth/2026-10-29-selection-batch/tests/red-mutations.mjs [out.json]
    node proof/growth/2026-10-29-selection-batch/tests/newly-expired.mjs 3c9f2d913
    node proof/growth/2026-10-29-selection-batch/browser/selection-batch.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-29-selection-batch/browser/selection-batch.mjs http://127.0.0.1:8127/ --expect-red    (with the previous ArchitectWorkspace.tsx, ArchitectInspector.tsx and DrawingPrimitives.tsx put back: git show 3c9f2d913:<path>; restore with git show HEAD:<path>)
