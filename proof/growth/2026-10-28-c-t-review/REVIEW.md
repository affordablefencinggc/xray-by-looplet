# Topic 1 gap rows: a fresh review against the code (Wave 0), 2026-10-28

Written for: the chief (xray-engine-ad), to decide what can be built now and in what order. By: w-editor. Base: e6fe47a5 (integration tip when I wrote this). Documentation only: no
source file was changed and no register row is touched. Jev review is pending; nothing here claims approval.

Rows covered, in the order the chief gave (numeric): C-01, C-02, C-05, C-06, C-07, C-08, C-10, C-11, U-10, T-06, T-15, T-14. C-12 and C-13 are not repeated (C-13 is delivered,
C-12 waits for w-ux). The "first jobs" from walks 41 and 42 in `codex-work/TOPIC-1-drawing-and-takeoff-editing.md` are not part of this review.

## The short answer

- **Every one of the twelve rows is still what the register says: eleven gaps and C-01 partial.** I found no stale register text that changes a state, with one question mark: T-15's text predates a live
  classification worksheet (see T-15), so that row may need re-assessing. Several facts are worth adding to the text (toggle group selection and one-step delete exist on the takeoff side; the
  assistant applies batch edits on the architect side; see U-10, T-14, C-07 and T-06). Corrected 2026-10-29 after an independent review: the first version of this document said "nothing" on the
  architect side of U-10 and "No code" for T-15, and both were wrong.
- **None of them can be finished end to end today, because each needs a file another chat holds.** The architect rows need `ArchitectWorkspace.tsx` and `ArchitectInspector.tsx`
  (held by w-ux, U-09). The DXF halves of C-01, C-02, C-05, C-06 and C-10 need `exchange.ts` (held by w-storage). The takeoff rows need `TakeoffItemsView.tsx`,
  `TakeoffItemsPanel.tsx`, `Studio.tsx` and `store.ts` (held by w-storage). The board at 2026-10-28 00:03 shows all of these claimed.
- **What I can build now without touching a held file is pure logic with unit tests and no screen** (selection hit tests, transforms, origin transforms, classification and
  reclassification totals). That proves arithmetic, not a row, and nothing ticks. I have not started it; see "Decision for the chief".

## Table

State is the register's. "Exists" and "missing" are what I verified in code today (commands at the end). "Held" lists the claimed files the row cannot be finished without.

| Row | State | What exists | What is missing | Needs (held by) |
|---|---|---|---|---|
| C-01 polylines, exact coordinates | partial | Lines, circles and arcs are authored entities (`model.ts` 145-163). XRAY-made DXF restores the whole project exactly through an embedded, hash-bound model (`exchange.ts` 86, 196). Export writes LINE, CIRCLE, ARC, TEXT and closed LWPOLYLINE for wall and slab rings. | No polyline entity: an imported LWPOLYLINE or POLYLINE is exploded into separate lines (`exchange.ts` 226-237); a polyline with a bulge (an arc segment) is skipped with a warning (227-230). No Polyline or Arc tool (13 tools, `ArchitectWorkspace.tsx` 86-100; an arc is made only by Fillet, line 634, or by DXF import). DWG: only the Windows desktop bridge (`cadTransport.ts` 11-18), not testable in a browser. IFC: export only and only walls, openings, slabs and roofs (`ifc.ts`); no 2D line, arc or circle, no importer. | model.ts, drawing.ts (free); exchange.ts (w-storage); workspace and inspector (w-ux) |
| C-02 splines | gap | Nothing: no spline in the schema, the tools or the exchange (0 matches for "spline" in non-test source). A DXF SPLINE is skipped with the generic "not editable reference geometry" warning (`exchange.ts` 257). | A spline entity (control points, degree, tolerance), flattening for the plan and the sheet, DXF SPLINE export and import, a tool. | model, drawing (free); exchange (w-storage); workspace (w-ux) |
| C-05 origins and coordinate systems | gap | One global millimetre space (`units: "mm"`, `model.ts` 103) with level elevations. DXF export declares millimetres; import converts mm, cm, m, in, ft by $INSUNITS (`exchange.ts` 211-214). | A project origin, named local origins, a rotated working plane, a cursor readout in either system, and real-world coordinates kept through DXF. | model, a new transform module (free); exchange (w-storage); workspace for the readout and the origin tool (w-ux) |
| C-06 layers | gap | `Layer` in `model.ts` is a wall build-up layer (thickness, material), not a drafting layer. DXF export invents one layer per level, "LEVEL_<name>" (`exchange.ts` 14). Import ignores layers: everything lands on level 1. Lines, circles, arcs, walls, slabs, roofs, room tags and free dimensions have a `levelId` (`model.ts` 48, 91, 145-181). Four kinds do not: grids carry none and are drawn on every level (`model.ts` 164-175, `drawing.ts` 211-227), openings and wall-hosted dimensions carry a `wallId` instead (`model.ts` 56-87, 179), and the section line is one global a/b pair (`model.ts` 182). (Corrected 2026-10-29: this cell first said "Every drawn entity has a `levelId`".) A layer design that takes default membership from `levelId` needs a rule for those four. | A layer table (name, colour, visible, locked), an optional layer id on each entity, hidden entities not drawn or snapped, locked entities not editable, isolate, DXF layer names out and back in. | model, drawing (free); exchange (w-storage); workspace and inspector (w-ux) |
| C-07 selection and properties | gap | One selected id: `useState<string \| null>` (`ArchitectWorkspace.tsx` 155). The canvas handles pointer down, move, up (releases a pan only), wheel and context menu (1118-1135): no marquee. Shift is read only for redo (752). Single-object edit operations (Offset, Mirror, Trim, Extend, Fillet) act on one wall or line (`editOperation`, 594). The inspector edits one object. The editor's own selection UI edits one object at a time; the assistant's `edit_architect_elements` applies up to 200 by-id operations (remove, move-wall, set-wall, set-opening, set-slab, set-roof, set-level, set-lifecycle) as one validated draft and one undo step (`architectBridge.ts` 6 and 159-300, `appTools.ts` 441), so a batch property edit exists by id through the assistant and not from a selection (corrected 2026-10-29; the first version said there are no batch property edits). | Window (fully inside) and crossing (touching) selection, add and toggle, select all of a kind, a properties panel with "mixed" values, batch edits. | workspace and inspector (w-ux) |
| C-08 move, rotate, scale, copy | gap | Offset and Mirror each derive one copy with a new id (`editOperation`). Objects change by typed properties in the inspector, by Trim, Extend and Fillet, which rewrite existing walls and lines in place (`ArchitectWorkspace.tsx` 620-650), and in bulk by the assistant's batch edit (move-wall, and set-slab and set-roof points, move geometry). No drag-move. (Corrected 2026-10-29: this cell first said "only by typed properties in the inspector".) | Move, rotate about a point, scale (uniform; refused on hosted walls unless defined), copy and array; dimensions, openings and tags follow their host; ids kept on a transform, new on a copy; one undo for the lot. | workspace and inspector (w-ux); the maths and identity rules can be a pure module |
| C-10 blocks | gap | Nothing: no block or symbol definition, no instance. | Define from a selection with a base point, instances with attributes, edit the definition and watch instances follow, explode, DXF BLOCK and INSERT. | model, drawing (free); exchange (w-storage); workspace (w-ux) |
| C-11 constraints and parameters | gap | Wall-hosted dimensions are `{ wallId, offset }` only (`model.ts` 179): they report the wall, they cannot drive it. | A driving dimension that regenerates dependents. Expect partial: a narrow case (a rectangle room, an offset wall) with what is not constrained named. | model, a solver module (free); workspace and inspector (w-ux) |
| U-10 bulk operations and preview | gap | Takeoff side: Ctrl or Cmd click toggles a group of runs, areas and count markers (`IsoCanvas.tsx` 1292-1299, `store.ts` `toggleMultiSelect` 3319). Manual traces are not hit-tested there, so a trace joins the group only through the panel's source link, which clears the group first (`TakeoffItemsPanel.tsx` 136-138); gates are accepted by the store but unreachable from the canvas. Delete removes the group as one undoable step (`removeSelection`, `store.ts` 3347). Removing a takeoff item unassigns all its measurements in one action with no confirmation and no undo (`takeoffItems.ts` 1007-1016, `store.ts` 3013-3024). Architect side: no selection group, but the assistant applies batch edits and batch draws (up to 200 operations in one validated, undoable commit; in the default "ask" mode a card states the operation kinds and counts and the design revision before applying, and lists no affected items). A preview pattern exists: `TakeoffTransferPanel` shows per-line Add, Update, Keep or Remove before a material import or backup restore applies (`construction/takeoffTransfer.ts` 66-108, only for the ALTITUDE_SHA source). No preview of what a bulk action will change in either editor. (Corrected 2026-10-29: this cell first said "traces" in the group and "Architect side: nothing".) | A shared "affected items" preview (list with ids and labels, a count, Apply, Cancel) that C-07, C-08 and T-14 reuse. | a new component (free); mounting in workspace (w-ux) and in the takeoff view (w-storage) |
| T-06 trade and work-package classification | gap | `TakeoffItem` is `{ id, name, kind, wastePercent, packSize?, note }` and strict (`domain.ts` 478-490): no trade, work package or classification. A free-text `trade` exists on the run specification of a general takeoff (`domain.ts` 109). Trade also exists elsewhere: engine and CAD quantities carry a trade and are grouped by it (`takeoffResult.ts` `groupByTrade`, `CadQuantitiesList.tsx` 62-64), the job has a user-added trade list (`componentRegistry`, `store.ts` 2838-2846, `Studio.tsx` 1228-1269) and a two-value trade enum (`domain.ts` 557), and the unwired construction runtime has work packages `{ id, revision, trade, name, pack }` that every measurement must name (`construction/contract.ts` 235-243). None of them is on a `TakeoffItem`, so the gap stands (corrected 2026-10-29: this cell first said "only on the run specification"). Totals are per item and per sheet. | A user-definable hierarchy (trade, work package, cost code), every item bound to a node, reclassification that moves quantity between totals without creating or deleting a measurement. | domain.ts, takeoffItems.ts (free; takeoffItems.ts waits for the NUL fix, see below); the takeoff UI and store (w-storage) |
| T-15 cost code binding | gap | Defined in `planning/PROPOSED-REGISTER-EXPANSIONS.md` (map every item to an extensible multi-tier classification, "reports with no unclassified residue"). Code exists that covers much of it, but it is not bound to a takeoff item: the Cost workspace's "Quantity classification" worksheet (`industries/quantity-surveying`: `classification.ts` 23-128, `quantityForm.ts`, `QSReportPanel.tsx`, `report.ts` 48-63, `qsMeasuredGeometry.ts`) has a user-definable hierarchy of any depth (code, label, parent), assignment of items to nodes with cycle refusal, roll-ups, classified and unclassified totals, `unclassifiedItemIds`, a `classificationComplete` flag, a CSV with "Assignment" and "Classification path" columns, and rows that can bind to measured runs and areas. It landed in 834cb047 (2026-09-13), two days after T-15 was assessed (2026-09-11), so the row may need re-assessing. It is not bound to `TakeoffItem`, so the row is not met as it stands. (Corrected 2026-10-29: this cell first said "No code".) | The same hierarchy as T-06 plus an "unclassified" count that must reach zero, shown in the audit exports. | as T-06 |
| T-14 bulk edit, undo and recovery | gap | Deleting measurements, one or a group, is one undoable step, and the item assignments of the deleted measurements come back on undo (`store.ts` 1105 records them, 1052-1057 restores them). Adding, renaming, editing or removing a takeoff item, and assigning or unassigning a measurement, are NOT undoable: each only appends a job revision (`store.ts` 2978-3050, no history entry). | Bulk edit over quantities (assign many to an item, reclassify many) with the shared preview, and an undo for item and assignment changes, which does not exist at all today, that restores quantities and associations (sheet, source link, price-book mapping). | takeoff view, panel, store (w-storage) |

## What each row would take, in the order I would build it once files are free

1. **C-07 and U-10** first: a selection set (ids and kinds), window and crossing hit tests over lines, circles, arcs, walls, openings, slabs, roofs, grids, room tags and
   dimensions on a level, a mixed-value properties panel, and the shared preview. Everything else reuses it. History is already one step per `commit(draft)`
   (`ArchitectWorkspace.tsx` 234-269: a whole-project snapshot, 60 steps or 1,000,000 characters), so a batch built as one cloned draft is one undo with no change to history.
2. **C-08** transforms on top of the selection, with exact numeric tests (rotate 90 degrees about a point, scale 2 about a base point, copy and array) and the hosted-element rules.
3. **C-06** layers (optional `layers` list and optional layer id per entity, default layer for old files; a hidden or locked entity is skipped by draw, snap and every edit).
4. **C-05** origins (optional `origins`; a pure transform with a stated unit and tolerance, 1e-6 mm, round trip through save and DXF).
5. **C-01** polyline entity (open or closed, optional bulge per vertex), then **C-02** splines, sharing the DXF work: LWPOLYLINE with bulges and SPLINE in and out.
6. **C-10** blocks, then **C-11** a narrow parameter case. Both likely stay partial.
7. **T-06 and T-15** classification (bind `TakeoffItem` to the nodes of the existing Quantity classification engine instead of building a second hierarchy; corrected 2026-10-29), then **T-14** bulk edit on the takeoff side, reusing the U-10 preview. Both need item and assignment changes to be undoable first (today
   they are not), so the takeoff history is part of the work, in `store.ts` (w-storage).

Every schema change stays additive and optional (the `freeDimensions` pattern, `model.ts` 180-181), with an old-project reader test. `calloutPlacements` (D-12) and `plotStyles` (C-13) already follow it.

## What can be proved at the end

| Row | Realistic end state | Why |
|---|---|---|
| C-07, U-10 | verified once a journey window-selects one known subset, crossing-selects another, edits, previews, applies and undoes once to the original project | all in the browser, no format limit |
| C-08, C-06 | verified | exact numbers in unit tests; layers also need a DXF round trip |
| C-05 | verified for a stated unit and tolerance, or partial if DXF reference points are not carried | depends on the DXF import taking a base point |
| C-01 | partial: polyline round trip through DXF and the embedded model; DWG stays desktop-only and IFC carries no 2D curves | the bridge and the format, not the editor |
| C-02 | partial: control points and a flattening tolerance through DXF SPLINE; refused with a named message elsewhere | as the topic file expects |
| C-10, C-11 | partial, boundary named | block attributes and a general solver are large |
| T-06, T-15, T-14 | verified only if the unclassified count reaches zero on the journey and one undo restores quantities and associations | the register's own acceptance wording |

## Decision for the chief (no answer needed to keep me working)

I have built nothing unwired, because every row ends in a held file. Options:
- **A (my default): wait.** I do reviews and the NUL fix, and start C-07 and U-10 the moment you tell me w-ux has released the two workspace files, in the same order as above.
- **B: build the pure logic now** as small branches with unit tests and mutation proof and no screen: `selection.ts` (hit tests), `transform.ts`, `coordinates.ts`, and a
  classification model for the takeoff. It shortens the critical path after release. It adds code no screen calls yet, and no row ticks.
- Either way, tell me if any holder will release soon: I can claim and start on the first free file.

## Also found

- `ArchitectInspector.tsx` 785: the "Design objects" heading counts walls, openings, slabs and roofs only, while the list below it also holds lines, circles, arcs and dimensions.
  The count and the list disagree. It sits in a held file; a one-line fix for whoever holds it next.
- `takeoffItems.ts` holds a raw NUL byte (the key separator), so grep and ripgrep read it as binary; the fix you asked for waits for T-08 and T-05 to merge. (Correction, 2026-10-28: this
  line first said that git treats the file as binary. It does not: git's own diff and merge read it as text. See `proof/growth/2026-10-28-nul-key/`.)
- The takeoff side already has more than the register says for U-10, T-14 and C-07 (toggle group selection, one-step delete of measurements with their item assignments restored on
  undo). None of it is a window or crossing selection, a preview, or a bulk edit; the register states stay right, the text could mention it. It also has less than one would
  assume: item add, edit and removal and every assign or unassign are not undoable at all (T-14 row above), which a bulk edit and a reclassification both depend on.
- Correction of my first draft (commit 542c027a): it said that removing a takeoff item puts its assignments back on undo. That is wrong. It is the deletion of measurements that does
  (`store.ts` 1105 and 1052-1057); the comment at `store.ts` 197 is worded about "items" but the code records the assignments of the removed measurements.

## Register-text suggestions (suggestions only; the register is not edited here)

Each is an addition to the row's existing assessment text. States stay as they are (gap).

- **C-07:** "In the architect editor selection is one entity id (`ArchitectWorkspace.tsx`); the canvas has no marquee. In the takeoff plan, Ctrl or Cmd click toggles a group of runs, areas and count markers
  (`IsoCanvas.tsx`, `store.ts` `toggleMultiSelect`), with no window or crossing selection. The editors' own selection UI edits one object at a time; the assistant applies batch edits by id
  (`edit_architect_elements`, up to 200 operations, one undo step)."
- **U-10:** "The takeoff plan has toggle group selection and Delete removes the group as one undoable step; there is no preview of what a bulk action will change in either editor. The assistant applies batch edits and draws by id in one undoable step (a card counts the operations and
  lists no affected items), and removing a takeoff item unassigns all its measurements in one step with no confirmation and no undo."
- **T-14:** "Deleting measurements, one or a group, is one undoable step and the item assignments of the deleted measurements come back on undo. Adding, editing and removing takeoff items
  and assigning or unassigning a measurement are not undoable (each only appends a job revision). There is no batch edit over quantities, no preview, and no batch undo for item or assignment
  changes."

## How I checked (all read-only, at e6fe47a5)

- `grep -rIn -i spline src --include=*.ts --include=*.tsx | grep -v .test.` : 0 lines.
- `ArchitectWorkspace.tsx`: `type Tool` (86-100, 13 tools), `useState<string | null>` selection (155), `commit` (234), `editOperation` (594), canvas handlers (1118-1135).
- `exchange.ts`: export (8-179), import (180-263). `ifc.ts` (whole file). `cadTransport.ts` (whole file). `model.ts` 96-191.
- `store.ts` 186-200 (undo entry shape), 1040-1066 (what undo replays), 1092-1128 (`historyEntryFor`), 2978-3050 (item add, update, remove, assign: no history entry), 3322-3346
  (toggle group selection), 3347-3392 (`removeSelection`); `IsoCanvas.tsx` 1294; `domain.ts` 109, 478-490, 579-580.
- `node scripts/coord/board.mjs status` and `C:\repos\xray-coordination\board.json` at 2026-10-28 00:03 for who holds what; `codex-outbox.md` shows no Codex delivery on these twelve rows (the only Topic 1 delivery is codex-b's
  `feature/editing-escape-select`, walk 41 job 1, merged 2026-10-27 01:30), and `codex-work/deliveries/` has none either.
- Register rows read: C-01, C-02, C-05, C-06, C-07, C-08, C-10, C-11, U-10, T-06, T-14 (register text) and T-15 (`planning/PROPOSED-REGISTER-EXPANSIONS.md`).
- Added 2026-10-29 after the independent review of 2026-10-28 (all read-only; the line numbers are at e6fe47a5, like the rest of this document): `industries/quantity-surveying/classification.ts` (hierarchy, `unclassifiedItemIds`, `classificationComplete`);
  `assistant/architectBridge.ts` (`ARCHITECT_BATCH_LIMIT` 200, edit and draw schemas) and `appTools.ts` (`edit_architect_elements`); `domain.ts` 109 and 557 (trade); `model.ts` (which entities carry
  `levelId`, `wallId`); `IsoCanvas.tsx` 1292-1299 (what Ctrl or Cmd click hit-tests).

## Limits

Read-only review: I ran no browser journey and no test for it. Line numbers are at e6fe47a5 and will drift once the four delivered branches merge (model.ts and ArchitectWorkspace.tsx move). The claim
"nothing else holds a free alternative" rests on the board at one moment.
