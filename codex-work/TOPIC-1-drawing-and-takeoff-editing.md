# Topic 1: the drawing editor and the takeoff editor (C, T and U-10: 14 rows)

Why: residential, commercial and architecture work all start with drawing and measuring. Daniel's launch scope includes categories C (core drawing), T (takeoff), D (sheets) and U (workspace).
Today the architect editor draws walls, openings, lines, circles, arcs, grids, room tags and dimensions, with snaps, typed entry, offset/trim/extend/fillet and undo; the takeoff editor measures
lengths, areas, counts and assemblies with duplicate checks and audit exports. What a professional expects next is control over many objects at once: select by window or crossing, layers that hide
and lock, move/rotate/scale/copy that keep identity and dimensions, blocks, parameters, and the same discipline on the takeoff side (classify, bulk edit with undo, cost codes). This topic delivers it.
It is the largest topic and it changes saved-file schemas, so its first rule is: every schema change is additive and old files still open.

## The rows (register acceptance text, and the state)

| Row | Acceptance | State | Notes from the register |
|---|---|---|---|
| C-07 Selection and properties | Window/crossing selection and batch edits affect intended objects only | gap | |
| U-10 Bulk operations and multi-selection | Preview clearly reports affected items before applying changes | gap | shared preview for C-07 and T-14 |
| C-06 Layers and visibility | Hidden, locked and isolated layers retain correct entity membership | gap | NAME CLASH: `Layer` in `model.ts` is a wall build-up layer (thickness). CAD layers are a different thing; name them "drawing layers" |
| C-08 Move, rotate, scale and copy | Transform and undo preserve dimensions and IDs | gap | |
| C-05 Coordinate systems and origins | Local and project origins transform without drift | gap | |
| C-10 Blocks and reusable symbols | Definition update changes intended instances without broken attributes | gap | |
| C-11 Constraints and parameters | Driving dimension regenerates dependent geometry consistently | gap | the register lists it as needing a feature; expect partial |
| C-02 Splines and curves | Control points and curve tolerance survive supported exchanges | gap | |
| C-01 Lines, polylines, arcs and circles | Exact coordinates survive save and CAD exchange | partial | missing: a polyline entity, and coordinate survival through DWG and IFC rather than DXF alone |
| C-12 Dimensions, leaders and text | Annotation values update and plot legibly at scale | partial | only the free linear dimension is added; aligned-to-wall variants, angular and radial dimensions, leaders and user-placed text still do not exist |
| C-13 Hatches, lineweights and plot styles | Plot output matches declared styles | partial | no user control of lineweight, colour or plot style |
| T-06 Trade and work-package classification | Reclassification updates totals without duplicate measurements | gap | |
| T-15 Cost code and classification binding | Every measured item maps to a user-definable classification hierarchy and reports with no unclassified residue | gap | defined in `planning/PROPOSED-REGISTER-EXPANSIONS.md` |
| T-14 Bulk edit, undo and recovery | Batch operation restores all affected quantities and associations | gap | |

## What exists (checked 2026-10-25; re-check in your review)

Architect editor, folder `src/studio/architect/`: `ArchitectWorkspace.tsx` (the editor), `ArchitectInspector.tsx` (properties), `drawing.ts` (drawing helpers, free dimensions), `DrawingPrimitives.tsx`,
`model.ts` (the project schema `xray.architect/v1`, strict zod: walls, openings, slabs, roofs, lines, circles, arcs, grids, roomTags, dimensions, freeDimensions, section, sheet, sheetSet, issues,
alterationDrafts, alterationIssues; every drawn entity has a `levelId`), `persistence.ts`, `precision.ts` (snaps and typed entry, C-03 and C-04 verified), `history.ts` (undo and redo, C-14 verified;
60 steps and 1,000,000 characters is the cap), `sheets.ts`, `cadTransport.ts`, `exchange.ts`, `ifc.ts`, `ArchitectCadExchange.tsx`, `dxfConformance.test.ts`. The pattern for an additive schema change
is already in the file: `freeDimensions` is `.optional()` with a comment "Optional so earlier records stay valid". Follow it, and add a reader test with an old-shape project.

Takeoff editor, folder `src/studio/`: `takeoffItems.ts`, `TakeoffItemsView.tsx`, `TakeoffItemsPanel.tsx`, `domain.ts` (the item schema, it has a `trade` field), `store.ts`, `sourceAreaChanges.ts`,
`CadQuantitiesList.tsx`, `MarkupQuantity.tsx`, `pricing/priceBooks.ts` (the cost side, E rows). Step records of finished rows: `proof/growth/2026-10-21-c09-connected-geometry/`, `2026-10-22-c12-free-dimensions/`,
`2026-10-22-c13-screen-pdf-style-parity/`, and the T-row packages named in the register.

## Rules specific to this topic

- Saved shapes: additive only, optional new fields, a version note in the file, and a test that an old project (take one from the existing tests or fixtures) still validates and round-trips byte-for-byte
  where it did before. Backup, restore and migration are rows in category B (B-09, B-14): do not break them; run `proof/growth/` verifiers of rows you touch.
- Identity: a transform keeps ids; a copy gets new ids and never shares mutable records (the same rule B-03 enforces for projects).
- Every batch operation goes through `history.ts` as one transaction, so one undo restores everything, including takeoff associations.
- No screen shows a batch "applied" before it is: the preview step lists what will change (ids and labels), and a count.
- Synthetic projects only. Reuse `demonstration()` in `model.ts` or build fixtures in the test files.

## Waves

Wave 0, review. A fresh review of each of the 14 rows against the code and the register. Write `proof/growth/<date>-c-t-review/REVIEW.md`; fix stale register text. Branch `feature/editing-review`.

Wave 1, selection and the preview (C-07, U-10). A selection set model (ids, kinds), window selection (fully inside) and crossing selection (touching), shift-add and toggle, select all of a kind, a properties
panel that shows mixed values as "mixed" and edits all selected objects at once, and a shared "affected items" preview component (list, count, apply, cancel) that Wave 7 reuses. Done when a journey
window-selects a known subset of a synthetic plan and a crossing-selects a different known subset, edits a property on the selection, sees the preview list the exact ids, applies, undoes once, and the project equals
its state before. Branch `feature/editing-selection`.

Wave 2, drawing layers (C-06). A layer table (name, colour, visible, locked), each entity gets an optional layer id (default layer for old files), hidden entities are not drawn or snapped to, locked entities cannot be
edited or deleted, isolate shows one layer. Membership is preserved by every operation (a trimmed line stays on its layer; a copy keeps the layer). Layers export to DXF layer names and import back. Done when the DXF round-trip
in `dxfConformance.test.ts` style keeps layer membership and a journey proves hide, lock and isolate on a synthetic plan. Branch `feature/editing-layers`.

Wave 3, transforms (C-08). Move, rotate (about a picked or typed point), scale (uniform, with a typed factor and base point; refuse non-uniform on hosted walls unless defined) and copy (single, multiple, array). Dimensions
and associated openings, tags and takeoff links follow the host; ids are kept (copy creates new). Typed entry works (C-04). Done when exact numeric results are asserted in unit tests and one undo reverses a multi-object
transform in the browser. Branch `feature/editing-transforms`.

Wave 4, coordinate systems (C-05). A project origin and named local origins (a user coordinate system) with a displayed cursor in either; export and import keep real-world coordinates. Prove no drift: a round trip through
save, DXF and back at 1e-6 of the stated unit. Done when the tests state the unit and the tolerance and the browser journey shows the same point in both systems. Branch `feature/editing-origins`.

Wave 5, blocks and parameters (C-10, then C-11). Blocks: define from a selection with a base point, insert instances with attributes (a tag text and a value), edit the definition and watch instances update while
per-instance attribute values survive; explode; DXF block export and import. Parameters: named driving dimensions on a small set of constrained shapes (a rectangle room, an offset wall) that regenerate dependents; if a
general constraint solver is out of reach, ship the narrow case and keep C-11 partial, naming what is not constrained. Branches `feature/editing-blocks`, `feature/editing-parameters`.

Wave 6, annotation, plotting, exchange (C-12, C-13, C-01, C-02). Aligned, angular and radial dimensions, leaders and placed text (values update when geometry changes; text plots legibly at scale on a sheet); lineweight,
colour and plot style controls on layers and entities, with the sheet PDF honouring them (extend the parity checks of `pdfStyleParity.test.ts`); a polyline entity and coordinate survival through the supported exchanges
(DXF yes; DWG and IFC only if the existing bridges carry it, and say which); splines as control points with a tolerance, exported where the format supports it and refused with a named message where not. Branches
`feature/editing-annotation`, `feature/editing-plot-styles`, `feature/editing-polyline-spline`.

Wave 7, the takeoff side (T-06, T-15, T-14, reusing Wave 1). Classification: a user-definable hierarchy (trade > work package > cost code), every measured item bound to a node, an "unclassified" count that must reach zero
for the row to claim "no unclassified residue", and reclassification that moves quantity between totals without creating or deleting a measurement (assert totals before and after to the unit). Bulk edit with the shared preview and
a single undo that restores quantities and associations (the sheet, the source link, the price-book mapping). Bindings appear in the audit exports (T-13 stays verified: run its verifier). Branches
`feature/takeoff-classification`, `feature/takeoff-bulk`.

## First jobs, from the independent walk 41 (a designer with no plan file), before Wave 1

The checker walked a designer drawing a 6 m by 4 m extension from scratch (proof/growth/2026-10-24-chrome-checklist, "Walk 41", walk-41/ and the w41-* captures). Every task was possible and the hand sums matched (room 22.62 m2, wall 12.204 m2 net of two windows, gable roof 36.596 m2, scale bar 99.4 mm for 5 m at 1:50), so the drawing engine is sound. What stops a first-time designer is below. Do them in this order, one branch each, each with a red run and a Self-walk line, and re-run the Design harnesses that already exist. Chat `xray-engine-89` owns the Design header and the 3D viewers; claim `ArchitectWorkspace.tsx` and the files you touch on the board first.

1. **Esc leaves the tool, Select selects (walk 41 L1).** Esc left the Wall tool on, so clicking a wall to select it drew three diagonal walls and took nine Undo clicks to recover. Esc must return to Select in every drawing tool; the active tool is named on screen; a click on an existing object with Select selects it and never draws. Undo and Redo name what they undo ("Undo: add wall"). Delete on a wall that carries windows, dimensions or a room asks first, or says what it removed with an Undo link (today it removed the wall, two windows, their dimensions and the room with no word; Ctrl+Z restored all, which must keep working, including after a reload).
2. **Dimensions are objects (L2).** A dimension cannot be selected again once deselected and is not in the Design objects list. Each click on a wall made one, inside the room (offset 650 mm), so a stray 6000 stays on the sheet. Make every dimension selectable by click and listed, deletable, and place new ones outside the footprint by default with the offset editable; say whether the value is centreline or outside (hand dimensions read 6000 centreline, not the 6140 outside).
3. **Wall thickness is one number (S3).** Walls start as a 260 mm four-layer assembly changed layer by layer, wall by wall. Add a "Wall thickness" control for the selected walls and for new ones: it scales a named core layer and shows the arithmetic (total = sum of layers); the layer editor stays; old projects open unchanged.
4. **A wall-length list (S4, the one gap in the quantities).** Materials & cost has net areas per wall layer, the roof, a room schedule and a door and window schedule, but no list of walls with length, height and net area. Add it with totals, and fix the page's lead (it opens on volume and "0.0 kg": hide weight when no weight data exists) and the CSV (float noise: write fixed decimals).
5. **The printed sheet (S5), after Wave 6's annotation work: automatic dimension strings** (overall and per opening, stating their reference), title block fields for date, designer and client, an elevation view for the A-A marker, and the roof and a 3D view on the sheet; the DXF carries layers (walls, openings, dimensions, text) and the dimensions.
6. **Tablet (S7).** The 3D view sits under the plan and a third of it is covered by overlays at 834x1112; make the plan and the 3D reachable without overlap.

Not yours (chat 89 has them): the header's three names, Sync saving the design as "Authored design revision NN.pdf" and the next day's "drawing lineage needs attention", Design reopening on Source annotations, and Visualise failing on the design with a 422 (it tries to trace the exported sheet).

### Added from walk 42 (a fencer quoting a 38 m pool fence), takeoff side

The checker found that on this path the studio generates NO fence materials (no posts, rails, pailings, panels, gate kits, concrete or fixings) even with the takeoff type set to Fencing, pool barrier, 1.2 m, bay width 2.4 and the run and gates approved; the 2.4 m is stored on the run and used nowhere. That is a question for the owner (see the chief's note), not a job to start here. What belongs to this topic:

7. **A gate is selectable and editable (walk 42 L2).** Clicking a gate's dot selects the run, so the only ways back are the Checks links or remove-and-replace, and the replacement was named "Gate 02" beside the existing "Gate 02". Gates are selectable, editable (width, type, self-closing, latching) with linked labels, and names stay unique.
8. **A typed length (S5).** There is no length field: dragging a run end to 40.99 m, 41.00 m is not reachable. A selected run shows its length in a field; typing changes the run and says it did.
9. **"Existing post, do not supply" (S3)** in Post overrides, and a self-closing gate option for a pool barrier (S2).
10. **Approvals change something or say they do not (S4).** Approvals are required but change nothing downstream, and every edit makes a new revision: the approval screen says what an approval gates, and an edit does not silently invalidate it.

## Browser proof that every wave needs

Desktop 1280x800 and tablet 834x1112, real pointer events (a window selection is a real drag), synthetic projects, a green run and an `--expect-red` run, every capture opened and looked at by you. Reload once per journey
to prove save and restore. Use the harness pattern in `proof/growth/2026-10-25-trace-visibility/browser/trace-visibility.mjs` and the C-row packages above. When a wave changes a saved shape, also run the existing
architect, pricing and planning suites listed in README section 3.

## Exit checklist

- Every row has a fresh review and an honest state. Verified only where the acceptance sentence is demonstrated end to end; expect C-11, C-02 and the DWG/IFC half of C-01 to stay partial with the boundary named.
- Old projects and old backups still open (tests prove it).
- One undo reverses any batch, in the editor and in the takeoff.
- No new row is claimed for exchange formats beyond what a conformance test shows.
