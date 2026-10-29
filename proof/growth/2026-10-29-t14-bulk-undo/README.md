# T-14 Bulk edit, undo and recovery (2026-10-29, worker w-quality)

Branch `feature/takeoff-t15-classification` in `C:\repos\xray-engine-w-quality`, after T-15 on the same files (integration `004329fad` is the base). Code commits `6568f492c`, `0bfda2a45` and `62237c34a`; evidence after them.

This follows the chief's option (b). The change expires the same 9 ticked rows as T-15 (see `gates/gates.txt`).
- New test file to register: `src/studio/takeoffBulk.test.ts` (T-15's `src/studio/takeoffClassification.test.ts` is still to register too).
- One existing test changed by design: `src/studio/undoSelection.test.ts` (see below).
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The register row is a gap:

> "Batch operation restores all affected quantities and associations."

The assessment said: "There is no batch edit over quantities, and therefore no batch undo or recovery of affected associations." Before this change, adding, editing, removing and assigning takeoff items wrote the job directly, outside the undo history. Removing an item dropped its assignments with no way back.

## What changed

**Takeoff changes are undo steps.** The studio already has one undo history (`traceUndoStack` and `traceRedoStack`, 100 steps) for geometry. Takeoff changes now join it, so Ctrl+Z, Ctrl+Y and the Trace details Undo and Redo reach them in order with everything else.
- `store.ts`: a new command `{ type: "takeoff-change", summary }`. Its history entry keeps the takeoff items and assignments before and after (`entry.takeoff`).
- Adding, editing (name, waste, stock length, classification), removing and assigning an item each record one step. So does each bulk action below.
- Undo and redo apply only what the step changed (`mergeTakeoff` in the new `takeoffBulk.ts`). An item or assignment that the step did not touch is left alone, so a change made in between survives both undo and redo.
- If something the step changed was changed again outside the history, the undo is refused, the step is dropped, and the studio says it was skipped (the existing `HistoryConflict` path). Nothing is overwritten.
- Each undo and redo appends a job revision ("Undid a takeoff change." / "Redid a takeoff change.").

**Bulk assign.** In the measurements table each row has a "Choose <measurement>" box. With some chosen, an "Assign the chosen measurements" bar offers an item and a Preview.
- The preview (`previewBulkAssign`) lists every chosen measurement with its quantity and its item before and after, and every item total that moves, before and after. Nothing changes until "Apply N changes".
- Apply is all or nothing (`assignMeasurements`): a measurement of the wrong kind, a missing one, or the same one twice refuses the whole batch.
- It is one undo step.

**Bulk classify.** In the takeoff items table each item has a "Choose item <name>" box. With some chosen and a T-15 hierarchy present, a "Classify the chosen items" bar previews each item's classification before and after (`previewBulkClassify`), then applies it as one step. A refused batch changes nothing.

**Recovery.** Removing an item is now one step that keeps the item, its classification and all its assignments; one undo brings them all back.

**The takeoff's own undo line.** When the latest step in the history is a takeoff change, the takeoff panel shows "Last change: <summary>" and an "Undo last takeoff change" button. After a bulk action it also says "Assigned N measurements in one step. Undo puts every one back."

**Layout.** The "Choose" box sits inside the Measurement cell, not in a column of its own, so the measurement table's fixed column widths stay on their columns (`62237c34a`; found while reading the captures; a render test now holds it).

## Evidence

### Unit tests

See `gates/unit.log`. `takeoffBulk.test.ts` has 9 new tests:

Pure parts:
1. Assigns many measurements at once, all or nothing: an empty set, a duplicate, and a wrong-kind measurement each refuse the whole batch.
2. The assign preview lists every measurement and every item total it moves, counts only real changes, reports problems, and changes nothing.
3. The classify preview lists each item before and after.
4. `mergeTakeoff` puts a step back exactly, keeps later additions, and refuses when something the step changed was changed again.

In the store:
5. A bulk assignment is one step; one undo puts every measurement back; redo applies it again.
6. Removing an item is undoable: the item, its classification and all its assignments come back.
7. A bulk classification is one step, and a refused batch changes nothing.
8. Undo and redo apply only what the step changed, so a change made in between survives both.
9. An undo that would overwrite a later change is refused and skipped, not applied.

`TakeoffItemsView.test.ts` gains one test: with bulk assign on, the header still starts with Measurement, and the Choose box sits in the Measurement cell.

`undoSelection.test.ts`: one existing test assigned an item and then expected one undo to undo the geometry before it. An assignment is now a step of its own, so the test undoes twice. This is the intended change, not a regression.

All 14 break-on-purpose mutations turn the tests red (`gates/mutations.json`): 7 in `takeoffBulk.ts`, 5 in `store.ts` and 2 in `TakeoffItemsView.tsx`.

### Browser runs

`browser/t14-bulk-undo.mjs` writes `browser/t14.json`: PASS, 2 runs, 22 checks, 8 captures, 0 browser errors, source `62237c34a` with no uncommitted changes. Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh profile each time.

**Setup** (not the behaviour under test): the synthetic SC10 job from the E-08/E-09 package is seeded (a calibrated 5 m run and a 4 m run on a synthetic SVG source), with a Quantity classification worksheet holding B Superstructure > B.2 External walls and B.3 Internal walls. The T-15 proof builds that hierarchy by hand; here it is setup.

**Under test,** with real clicks and key presses:
1. Add the items "External wall" and "Partition".
2. Choose both runs, pick External wall with the keyboard, and press Preview. The preview reads "Measured wall A (5.00 m): not assigned -> External wall", "Measured wall B (4.00 m): not assigned -> External wall" and "External wall: 0.00 m -> 9.00 m". The job still has no assignments.
3. Apply. Both runs are assigned, External wall reads 9.00, and the takeoff says 'Last change: Assigned 2 measurements to "External wall".'
4. Press "Undo last takeoff change". Both runs are back to "Not assigned" (store and the two row choices) and External wall reads 0.00. Ctrl+Y applies the batch again.
5. Choose both items, classify them as B.2 with a preview ("External wall: Not classified -> B Superstructure > B.2 External walls", and the same for Partition), apply, then Ctrl+Z: both are unclassified again.
6. Classify External wall as B.2, remove it (its two assignments go with it), then press "Undo last takeoff change": External wall is back, classified B.2, with both runs and 9.00 m.
7. After a reload, the recovered state is kept.

**Captures** (`runs/*`). I inspected all eight:
- `01-bulk-assign-preview.png`: the preview with both rows, the 0.00 to 9.00 m total, and "Apply 2 changes".
- `02-bulk-assign-applied.png`: the "Last change" line with its Undo button, and External wall at 9.00 m.
- `03-after-undo.png`: the measurement rows reading "Not assigned". On desktop the measurements table is scrolled sideways to show the Item column, so only Measured wall A is in view; the tablet capture shows both.
- `04-removal-undone.png`: External wall back with B.2 and 9.00 m, and the classification summary complete.

### Red runs

Both fail at both sizes, as expected. I inspected their failure captures:
- `browser/t14-red-preview-total.json`: `takeoffBulk.ts` does not add the moved quantity to the target item. The preview reads "External wall: 0.00 m -> 0.00 m" (`runs-red-preview-total/*/99`).
- `browser/t14-red-undo-skips-takeoff.json`: `store.ts` does not apply the takeoff part of a history entry. After "Undo last takeoff change" both runs stay assigned and External wall still reads 9.00 m; the undo line has moved on to the step before (`runs-red-undo-skips-takeoff/*/99`).

### Gates

See `gates/gates.txt`. The repo runner needs `takeoffBulk.test.ts` and `takeoffClassification.test.ts` registered first, so it was run with both added to its list.

## Limits

- **Session history.** Undo history lives for the session, like the existing geometry history (100 steps). After a reload the state is kept but cannot be undone.
- **One shared history.** Ctrl+Z undoes the latest step, whatever it was. The takeoff's own button appears only when the latest step is a takeoff change. There is no takeoff-only Redo button; Ctrl+Y and the Trace details Redo work.
- **What a bulk action covers.** Bulk assign and bulk classify only. There is no bulk edit of waste, stock length or names, no bulk remove, and no selection on the drawing itself (that is C-07 and U-10, in w-editor's list).
- **Deleting a measurement.** Deleting a run or area on the drawing is a geometry step, as before. This change does not alter how that step treats the run's assignment.
- **Pre-existing layout finding (not changed here).** In the measurements table the fixed widths in `src/styles.css` (190+56+100+160+158+220 = 884 px, equal to the table's minimum width) leave the seventh column, "Model parts", 0 px wide. Its contents then wrap one character per line and make every row about 525 px tall (measured at both sizes; see `03-after-undo.png` at tablet). The widths date from `61df211cd`. `styles.css` is not claimed by this row, so it is reported, not fixed.

## OWNER-QUESTIONs (safe defaults applied)

- **Should takeoff changes share one undo history with drawing edits, or have their own?** Default: one history. Ctrl+Z then always means "the last thing I did", and nothing can be undone out of order.
- **Should an undo that would overwrite a later outside change be forced?** Default: no. It is refused and skipped, and the studio says so.

## Proposed register wording

**T-14: gap to partial.**

Proposed text: "Takeoff item changes (add, edit, classify, remove and assign) are undo steps in the studio's one history. Bulk assign of chosen measurements to an item, and bulk classify of chosen items, each show a preview of every affected measurement or item and every item total before and after, apply all or nothing, and undo as one step. Removing an item and undoing it brings back the item, its classification and all its assignments. Undo and redo apply only what the step changed, and refuse rather than overwrite a later change. In the browser two runs are assigned to one item in one step (0.00 to 9.00 m), one undo returns both to unassigned and Ctrl+Y redoes it, a bulk classification is reversed by Ctrl+Z, and an undone removal restores the item with B.2 and 9.00 m."

- Code: `6568f492c`, `0bfda2a45`, `62237c34a`.
- Proof: `proof/growth/2026-10-29-t14-bulk-undo/README.md`.
- Remaining: "Bulk operations cover assignment and classification only; the history lasts for the session; no selection on the drawing itself (C-07, U-10)."
