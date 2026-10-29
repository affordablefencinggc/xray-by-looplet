# C-06 drawing layers: hide, lock and isolate keep every object where it is

Row: C-06 Layers and visibility - "Hidden, locked and isolated layers retain correct entity membership." Register state before: gap.
Run date: 2026-10-30 (local). Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (clone C:\repos\xray-engine-w-editor, based on integration wave 19 tip 5edefd562).
Result: PASS at desktop 1280x800 and tablet 834x1112, 128 journey checks in all (5 scenarios, each run at both sizes: 64 checks at each), 0 browser errors; the red run fails every scenario against its deliberate break.

## What changed

A design may carry a layer table (`drawingLayers`: id, name, visible, locked) and each object may carry a `layerId`. An object with no layer id is on the default layer General, so every earlier design is valid and is stored byte for byte as it was (the wall's own `layers` are its material layers and are not touched).
- Membership: an opening and the dimensions a wall hosts follow their wall until they are given a layer of their own; the section line A-A is always on General.
- Hide, show, lock, unlock, isolate and rename change the layer table and no object: every saved object record is byte for byte what it was.
- A hidden layer's objects are not drawn on the plan, not picked, not taken by the marquee or by Select all of a kind, not snapped to, not printed on a sheet, and they do not stay selected when the layer is hidden. Quantities, rooms, schedules and the 3D view are computed from the whole design and do not change.
- A locked layer's objects are drawn and can be selected but not changed, moved to another layer or deleted: `revise()` refuses with a sentence naming the object and the layer, and a delete that would take a locked object with it (a wall that hosts a locked window) is refused too. Undo, Redo, Restore, a confirmed CAD import and Load demonstration are not refused by a lock.
- What a tool draws goes on the current layer (a door, window or dimension on a wall follows its wall); an offset, a mirror, a copy and a fillet arc keep the layer of what they were made from. Nothing can be drawn onto a locked current layer: the sentence says so.
- The default layer General cannot be deleted or renamed; a layer that holds objects cannot be deleted; names are unique without regard to case, at most 60 characters, at most 100 layers.
- DXF: a design with a layer table is written one DXF layer per layer under its name, each object on its own layer, a hidden layer frozen (group 70 = 1) and a locked layer locked (4), with everything on a hidden layer still in the file. A design without a table is written exactly as it was (two recorded hashes of the earlier exporter's output are asserted). A changed or foreign DXF brings each line, polyline, circle and arc back on a layer of its DXF layer's name ("0", "General" and X-Ray's own LEVEL_ layers are the default layer), frozen or off as hidden, locked as locked, at most 100 layers, names at most 60 characters, and the import warnings say what was done.
- The DXF compatibility report words the layer rule; the PDF report counts the objects a hidden layer leaves off the sheet; Undo words a layer-only step "change layers"; the restore preview counts drawing layers.
- New files: `drawingLayers.ts` (rules), `dxfLayers.ts` (DXF side), `LayerPanel.tsx` and `layerPanel.css` (the panel). Changed: `model.ts`, `drawing.ts`, `selection.ts`, `editingFeedback.ts`, `batchEdit.ts`, `exchange.ts`, `conversionReport.ts`, `importPreview.ts`, `transforms.ts`, `ArchitectWorkspace.tsx` (hook-ins in one commit).

## Evidence

Unit suites: `src/studio/architect/drawingLayers.test.ts` (12 tests) and `dxfLayers.test.ts` (11 tests), plus the wiring scope test `editorWorkspace.scope.test.ts`.
- Red first (`tests/prior-code-check.mjs 5edefd562`): with the 9 existing source files this branch changed put back as the base commit has them (the new modules stay), 19 of the 23 tests go red and 4 stay green: the ones that only guard unchanged behaviour (an earlier design is stored byte for byte, the earlier exporter's output hash, X-Ray's own LEVEL_ layers read as before, the pure layer-table reader). Output: `tests/prior-code-check.out.txt`, `.json`, `.tap`.
- Deliberate breaks (`tests/red-mutations.mjs`): 52 breaks of the layer rules, the places that use them, the DXF layer names, the workspace hook-ins and the panel, each matching its target exactly once; 52 turn a test red, none is missed. One break that changed nothing (the schedule view's guard, a view whose marks never carry an object's id) was dropped as an equivalent mutant. Output: `tests/red-mutations.out.txt`, `.json`.

Browser journey `browser/layers.mjs` (editor-lib.mjs holds the helpers). Headless Chrome at desktop 1280x800 and tablet 834x1112, real pointer events and real typing, each scenario in its own context from the loaded demonstration design. Result files: `browser/layers.json` (green, 128 checks), `browser/layers.red.json` (red), console output beside them.

| Scenario | Checks at each size | Red run: the break it is run against, checks failed (desktop, tablet) |
| --- | --- | --- |
| hide | 20 | the plan draws what is on a hidden layer: 3/20, 3/20 |
| sheet | 6 | the sheet prints what is on a hidden layer: 1/6, 1/6 |
| lock | 19 | a change to an object on a locked layer is not refused: 5/7, 5/7 |
| current | 7 | what a tool draws is not put on the current layer: 6/7, 6/7 |
| dxf | 12 | the DXF writes every object on its level's layer whatever layers the design has: 5/11, 5/11 |

What the scenarios check (all against the saved design in browser storage and the page, never the app's own code):
- hide: Wall 1 and Wall 2 are picked with real clicks and moved with Move selection: 5 objects change layer (the two walls, the window W01 on Wall 1 and the two dimensions their walls host) and only the two walls carry a layer id; hiding changes only the layer table (every saved object byte for byte, revision +1); the plan draws no mark of the 5 objects and every other mark as before; a click where Wall 1 was picks the slab drawn there now; a window drag round the whole plan takes the 3 walls that are drawn and not the 2 hidden; the Door and window schedule still lists W01; showing puts every mark back; Undo is named "change layers" and the panel no longer says "Layer Existing shown" after it.
- sheet: the two room tags are put on a layer Rooms; the exported sheet PDF (read with the repo's PDF text reader) prints STUDIO and WORKSHOP while the layer is shown, neither while it is hidden (the dimension text 9000 and the rest still print), and both again when it is shown again.
- lock: Wall 1 stays selectable; a typed height change is refused with "Wall 1 is on the locked layer "Existing", so it cannot be changed. Unlock the layer first."; Delete is refused naming the three objects the delete would take (Wall 1, W01, Dimension); nothing is deleted; with the locked layer current the panel warns and a drawn line is refused ("The layer "Existing" is locked, so nothing can be added to it..."); drawn on General it goes through with no layer id; Undo is not refused (the first Undo takes the lock off, the next puts the height back); after a reload the layer is still locked and a delete is still refused.
- current: a line, a wall and a door drawn with the tools go on the current layer (the door through its wall), an offset copy keeps its source's layer, with General current the next line carries no layer id, and the panel counts what Proposed holds.
- dxf: the export has the layers General, Existing and Proposed and no LEVEL_ layer; flags 0, 1 and 4; the hidden layer's entities are still in the file; the unchanged file restores the same design (layers, states, every object); a changed file brings every object back on the layer of its name (counts equal the file's own entities), Existing hidden, Proposed locked, NEW holding the line added in CAD, and the import says so.

Independent reader: ezdxf 1.4.4 (a DXF reader that has nothing to do with this code) opens the exported DXF files of the journeys, audits them (no error) and reads the layer table, each layer's frozen and locked state and each entity's layer: `readers/ezdxf-read.py`, 25 checks over the C-06, C-05 and C-01/C-02 files (PASS) on the desktop files (`readers/ezdxf-read.json`) and the same checks on the tablet files (`readers/ezdxf-read.tablet-834x1112.json`). `readers/tamper-check.mjs` changes one thing in a copy (a layer written not frozen, not locked, the hidden layer's objects moved to General, a UCS origin a millimetre out, the section line without its height, a polyline vertex 0.1 mm out, a polyline written open, a spline control point and the spline tolerance changed): the reader passes the untouched files and fails every one of the 9 copies on the check that names the change (PASS); `readers/tamper-check.json` and, for the tablet files, `readers/tamper-check.tablet-834x1112.json`. Found and fixed on the way: the reader first picked "the polyline" by an exact first-vertex match, so a vertex written 0.1 mm out was reported by the identification check and not by the vertex check, and the open-polyline tamper matched 16 closed four-vertex polylines (the journey's polyline and the outlines the exporter writes for the design's other objects) instead of one; the reader now finds the polyline within a millimetre and the tamper names its first vertex.

Captures (`runs/desktop-1280x800/` and `runs/tablet-834x1112/`; every one was opened and read at both sizes):
- 01-before-hiding: the plan with Wall 1 (the top wall, with the window W01) and Wall 2 (the right wall) selected (salmon; the left wall is not), the inspector reading "2 objects selected: 2 walls" and the toolbar's Undo "edit 2 walls".
- 02-plan-hidden: the same plan after hiding Existing: the top wall with its window and the right wall and their dimension lines are gone, the selection is cleared, the 3D view is unchanged.
- 03-layers-panel: the panel after Undo hid the layer again: the row struck through with a Hidden badge, the pressed Hide, General's Isolate pressed (it is the only layer shown) and the warning that new objects would go onto a hidden layer.
- 04-rooms-layer: the panel with the layer Rooms holding the two room tags (2 objects) and General 18.
- 05-delete-refused: the refusal above the drawing, naming Wall 1, W01 and Dimension and the layer.
- 05-lock-panel: the panel with Existing locked: the Locked badge, the pressed Lock, the warning about a locked current layer, the row "5 objects, 1 selected, drawing here".
- 06-current-layer: the panel after drawing on two layers (Proposed 4 objects, General 21) with Precision modify open above it.
- 07-imported-layers: the panel after the changed DXF is imported: General, Existing (Hidden), Proposed (Locked) and NEW (1 object).
Exports kept beside them: `architect-design-layers.dxf`, and the three sheet PDFs.

## Proposed register wording

C-06 Layers and visibility - State: verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. A design carries an optional layer table and each object an optional layer id (no id is the default layer General; earlier designs are valid and stored as they were). Hiding, showing, locking, unlocking, isolating and renaming a layer change no object record. A hidden layer's objects are not drawn, picked, boxed, snapped to or printed (and quantities, rooms, schedules and 3D are unchanged); a locked layer's objects can be selected but a change, a move to another layer or a delete is refused with a sentence naming the object and the layer; what a tool draws goes on the current layer and a copy, an offset and a fillet keep their source's layer. The DXF is written one layer per layer (hidden frozen, locked locked, everything still in the file) and a changed drawing brings each object back on the layer of its name; an independent reader (ezdxf) reads the same layers and states. Proved by 52 deliberate breaks, the previous code, and a headless Chrome journey at desktop 1280x800 and tablet 834x1112 with real pointer events (128 checks, red run against five breaks, every capture opened). Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/drawingLayers.ts`; `src/studio/architect/dxfLayers.ts`; `src/studio/architect/LayerPanel.tsx`; `src/studio/architect/model.ts`; `src/studio/architect/drawing.ts`; `src/studio/architect/selection.ts`; `src/studio/architect/exchange.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/drawingLayers.test.ts`; `src/studio/architect/dxfLayers.test.ts`. Proof: `proof/growth/2026-10-30-c06-drawing-layers/README.md`. Limits as in the README.

## Limits (named, not hidden)

- A layer has a name, a visible flag and a locked flag: colour, lineweight and linetype are not modelled (C-13 plot styles are by role).
- The 3D view, the takeoff, the quantities, rooms and schedules ignore layers on purpose: a hidden object is still in the 3D view and in the Door and window schedule, and a locked object is not dimmed on the plan (the badge and the refusal say it).
- An issued drawing set's snapshot (`issueHistory.ts`) does not carry the layer table, so a re-created earlier issue shows objects that were hidden when it was issued. The chief has decided this is the very next branch (it expires D-13 and D-15, which he re-pins).
- The assistant bridge creates objects on the default layer, not the current layer; its edit report does not name layers.
- A layer frozen or locked in CAD on a drawing X-Ray wrote and that has not otherwise changed is not read back (the embedded design is restored as it was); on a changed or foreign drawing the layer table is read.
- DWG: the desktop translator's handling of frozen and locked layers is not checked here (the web app has no DWG), so the DXF is the exchange that is proved.
- Undo and Redo pass `ignoreLocks`, but history is made of whole-design snapshots, so a lock is its own undo step and the browser cannot reach a case where it matters: that rule is proved by the unit test and the scope test, and by a deliberate break, not by the journey.
- The Layers panel is below the plan in the drawing column (scroll); it is a details panel like Precision modify.

## Newly expired rows, and the re-run

`tests/newly-expired.txt` (the output of `tests/newly-expired.mjs 5edefd562`): this branch expires exactly the six rows whose list names `ArchitectWorkspace.tsx`: C-03, C-04, C-09, C-14, T-07 and T-12. They are re-run once in this delivery with the wave 13 harnesses copied unchanged: `proof/growth/2026-10-30-w-editor-reprove-<row>/`. `precision.ts`, `geometry.ts`, `importPreview.ts`, `exchange.ts`, `conversionReport.ts`, `transforms.ts`, `batchEdit.ts`, `model.ts` and `drawing.ts` expire nothing; I did not touch `ArchitectInspector.tsx` (it would expire D-07) or `sheets.ts` (D-08).

## Gates

`tests/gates.txt`, `tests/run-log.txt` and `tests/gates/`: the architect suites, the whole source suite (14 batches), tsc, the build, the five planning suites and the register's proof-expiry check, on the tip above with a clean tracked tree.

## For the chief

- Register these five new suites in `scripts/src-test-files.json`: `src/studio/architect/drawingLayers.test.ts`, `dxfLayers.test.ts`, `coordinateSystems.test.ts`, `draftingCurves.test.ts`, `editorWorkspace.scope.test.ts`.
- `importPreview.ts` (codex-1's file): one hunk in designBackupSummary, accepted by the chief: the restore preview counts polylines, splines, drawing layers and local origins.
