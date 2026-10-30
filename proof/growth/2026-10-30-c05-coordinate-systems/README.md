# C-05 coordinate systems: a project origin and local origins, no drift

Row: C-05 Coordinate systems and origins - "Local and project origins transform without drift." Register state before: gap.
Run date: 2026-10-30 (local). Code under test: `dce2f90779468d2f7d65b7e90329fa5394191c68` on `feature/editor-layers` (based on integration wave 19 tip 5edefd562).
Result: PASS at desktop 1280x800 and tablet 834x1112, 92 journey checks in all (3 scenarios, each run at both sizes: 46 checks at each), 0 browser errors; the red run fails every scenario against its deliberate break.
Units and tolerances (stated where they are asserted): the world is in metres and a point comes back from any chain of conversions to within 1e-6 m (one micrometre; a double holds a northing of 7e6 m to about 1e-9 m); the design and local frames are in millimetres and come back to within 1e-6 mm.

## What changed

- A design may carry `coordinateSystems`: a project origin (the world position of the design's (0, 0): easting and northing in metres, and a height in metres) and up to 50 named local origins (a point of the design in millimetres and the direction of its x axis in degrees anticlockwise on the plan; coordinates (u, v) in millimetres with v up the plan, as in CAD). Nothing is stored for a design that uses none, so an earlier design is stored as it was.
- The design's x axis is east and its y axis points south; the project origin does not turn the design. world = (easting + x/1000, northing - y/1000) in metres; a local origin reads (x - Ux, Uy - y) turned by minus its angle (quarter turns are exact).
- The status bar still reads "X a, Y b mm" first, then the world position when a project origin is set and the position in the local origin picked in the Coordinates panel: the same cursor point in each system.
- The Coordinates panel: set or clear the project origin; add, edit, move to the cursor ("Use cursor"), take X and Y from the cursor and delete local origins; numbers out of range, text that is not a number and a name already used (without regard to case) are refused with sentences; every change is one Undo step named "change coordinate systems".
- DXF: with a project origin the drawing is written in world coordinates (the file's millimetres east, north and up; the height is added to Z), each local origin is a UCS in the file's UCS table, and without them the file is exactly as it was (the recorded hashes). A changed or foreign drawing farther from the origin than a design reaches (a kilometre) is brought back to the origin with the project origin set to where it was, in whole metres, so exporting it again writes every coordinate back at the place it came in; the UCS of a file become local origins at the same world position and angle.
- The DXF report says the file is in world coordinates and lists the local origins.
- New files: `coordinateSystems.ts`, `dxfOrigins.ts`, `CoordinatesPanel.tsx`, `coordinatesPanel.css`, `CursorReadout.tsx`. Changed: `model.ts` (the field and its validation), `exchange.ts`, `conversionReport.ts`, `editingFeedback.ts`, `dxfLayers.ts` (shared unique safe names), `importPreview.ts`, `ArchitectWorkspace.tsx`.

## Evidence

Unit suite `src/studio/architect/coordinateSystems.test.ts` (8 tests): known values and quarter turns; a 2000-point chain world to design to local and back (world within 1e-6 m, design and local within 1e-6 mm); every set, change, remove and refusal; the readout lines; the DXF in world coordinates including every wall outline vertex, the UCS records and the unchanged file restoring the design bit for bit; world coordinates through a changed DXF within 1e-6 m (every object, the circle, both UCS); a survey DXF in metres beyond the design's reach brought back with the project origin in whole metres; the UCS read rules.
- Red first (`tests/prior-code-check.mjs 5edefd562`): with the 9 changed existing files put back as the base has them, 5 of 8 tests go red and 3 stay green (the pure conversions and the UCS reader, which only use the new modules).
- Deliberate breaks (`tests/red-mutations.mjs`): 45 breaks (a sign, an axis, a unit, a rounding, a limit, a missing term, in the maths, the rules, the readout, the DXF writer and reader and the import), each matching its target exactly once; 45 turn a test red, none is missed.

Browser journey `browser/coordinates.mjs` (uses `../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs`), headless Chrome at desktop 1280x800 and tablet 834x1112, real pointer events and typing. Results: `browser/coordinates.json` (green, 92 checks), `browser/coordinates.red.json` (red).

| Scenario | Checks at each size | Red run: the break it is run against, checks failed (desktop, tablet) |
| --- | --- | --- |
| readout | 26 | the world northing runs the wrong way: north is added to y instead of taken from it: 2/26, 2/26 |
| export | 8 | a polyline's vertices are written without the project origin: 1/8, 1/8 |
| import | 12 | a drawing brought back to the origin is moved 1 mm too far east: a drift of one millimetre: 6/10, 6/10 |

- readout: a project origin E 503210.5 m, N 6945120.25 m, height 12.5 m and Grid A (X 1200, Y 3400 mm, axis turned 30 degrees) are set in the panel; the real pointer is put on four wall corners (snapped, so the design numbers are exact) and the status bar's design, world and Grid A readings are each compared with the arithmetic done in the script (world to 1 mm, Grid A to the 0.1 mm the bar shows); Use cursor moves Grid A to the corner under the cursor, the cursor on it then reads U 0.0 V 0.0 and the corner 9000 mm east reads U 7794.2 V -4500.0; Undo is named "change coordinate systems" and puts it back; an Easting that is not a number, an Easting of 200000000 and a repeated name in another case are refused with their sentences and change nothing; a reload keeps both and the cursor reads in three systems again.
- export: the section line A-A (design (0, 1800) to (9000, 1800)) is written at X 503210500 to 503219500 and Y 6945118450 with Z 12500 (millimetres), every wall outline vertex is within the design's 9000 by 6000 mm of the origin, Grid A is a UCS at (503211700, 6945116850, 12500) with its x axis at cos 30 and sin 30 to 1e-12, and the unchanged file restores the project origin, Grid A and every wall and opening exactly.
- import: the exported file with a line added in CAD (so it is changed) is read as geometry; it lies beyond a kilometre so it is brought back to the origin with the project origin set in whole metres (E 503209, N 6945122 for that file); every segment of the file is a line at the same world position to 1e-6 m (checked against the segments parsed from the file text here), the line added in CAD is on the layer NEW, both UCS are local origins at the same world position and angle (to 1e-6 m and 1e-9 degrees), the cursor on the end of the section line reads the file's own coordinates E 503219.500 N 6945118.450, and exporting the imported drawing writes every segment back at the coordinates it came in at, to 1e-6 m.

Independent reader: ezdxf reads the UCS table (name, origin and axes) and the section line's world coordinates and its own UCS object turns a point of Grid A into the world point the design says to 1e-6 mm (`../2026-10-30-c06-drawing-layers/readers/ezdxf-read.py`, 7 C-05 checks, all hold; the tamper check moves a UCS origin a millimetre and drops the section line's height, and the reader fails on exactly those).

Captures (`runs/desktop-1280x800/`, `runs/tablet-834x1112/`; every one opened and read at both sizes):
- 01-cursor-in-three-systems: the status bar alone with the cursor on the corner (6000, 0): "X 6000.0, Y 0.0 mm", "World: E 503216.500, N 6945120.250 m", "Grid A: U 5856.9, V 544.5 mm", "endpoint".
- 01b-cursor-on-corner: the plan with the snap marker on that corner.
- 02-coordinates-panel: the panel with the project origin set, Grid A listed, the refused Easting still typed and the refusal of the repeated name.
- 03-after-restore: the panel after the unchanged DXF is imported: the project origin and Grid A are back.
- 04-imported-corner: the plan of the changed file after import. On the desktop the cursor is on the section line's end: the status bar reads X 10500.0, Y 3550.0 mm and World E 503219.500, N 6945118.450 m (the file's own coordinates), and the Coordinates summary shows the project origin the import set (E 503209, N 6945122, 2 local origins). The tablet viewport shows the imported plan and the toolbar's Undo "replace design" but not the status bar (the journey reads the same numbers from the page).
Exports kept beside them: `architect-design-world.dxf`, `architect-design-world-edited.dxf`, `architect-design-world-reexported.dxf`.

## Proposed register wording

C-05 Coordinate systems and origins - State: verified on code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. A design may carry a project origin (easting, northing and height in metres) and named local origins (a point and an axis angle); conversions between the design (millimetres, x east, y south), the world (metres) and a local origin (millimetres, v up) are tested to 1e-6 m in the world and 1e-6 mm in the design and local frames over a 2000-point chain; the status bar reads the same cursor point in each; a DXF with a project origin is written in world coordinates with the local origins as UCS records, a changed or survey DXF beyond the design's kilometre is brought back to the origin with the project origin set so that exporting it again writes every coordinate back to a micrometre, and an independent reader (ezdxf) reads the same coordinates and UCS. Proved by 45 deliberate breaks, the previous code and a headless Chrome journey at desktop 1280x800 and tablet 834x1112 with real pointer events (92 checks, red run against three breaks including a one-millimetre drift, every capture opened). Code commit `dce2f90779468d2f7d65b7e90329fa5394191c68`. Code: `src/studio/architect/coordinateSystems.ts`; `src/studio/architect/dxfOrigins.ts`; `src/studio/architect/CoordinatesPanel.tsx`; `src/studio/architect/CursorReadout.tsx`; `src/studio/architect/exchange.ts`; `src/studio/architect/model.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/coordinateSystems.test.ts`. Proof: `proof/growth/2026-10-30-c05-coordinate-systems/README.md`. Limits as in the README.

## Limits (named, not hidden)

- The project origin does not turn the design: its x axis is east and its y axis south (no grid convergence or true-north rotation). A local origin has an angle, but it is a readout and a DXF UCS, not a rotated working plane: typed entry, tracking and snapping still run in the design's axes.
- A design within a kilometre of (0, 0) in the file's own coordinates is imported where it is, with no project origin set (a georeferenced drawing whose coordinates happen to be small is not detected as georeferenced).
- A project origin set in CAD cannot exist (the file has no such record): on an unchanged drawing X-Ray restores its own; a UCS edited or moved in CAD on an unchanged drawing is not read back (the embedded design is restored as it was); on a changed drawing the UCS table is read.
- Only the project height is added to Z on export; the import is 2D and ignores Z.
- IFC does not carry the origins (no IFC site placement is written) and the DWG translator's handling of UCS records is not checked here (the web app has no DWG).
- Metric only (millimetres in the design, metres in the world); the display is 3 decimals in the world (a millimetre) and 0.1 mm in a local origin, the stored numbers are exact.
- The origins are not carried into an issued drawing set's snapshot (a sheet does not show them, so no sheet is affected).
- The Coordinates panel is below the plan in the drawing column (scroll).

## Newly expired rows

Same branch, same answer as the C-06 README: only `ArchitectWorkspace.tsx` expires rows, the six re-run in `proof/growth/2026-10-30-w-editor-reprove-<row>/`. Gates: `../2026-10-30-c06-drawing-layers/tests/gates.txt`.
