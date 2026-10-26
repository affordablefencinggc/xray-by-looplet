# Topic 4, wave 4: the openings of a traced model are told apart (door, window, not classified)

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). Before this, every gap in a traced wall was just "an opening", and its note said the drawing did not distinguish a door from a window. Now the model says which openings are doors, which are windows and which it could not classify, and the view shows the counts.

## What changed

- **A door is an opening a swing arc sits on.** The engine finds quarter-circle arcs on the sheet, whether they are drawn as a curve or as a run of short stroked segments (the way many CAD exports write them; the owner's own plan has none of the first kind and its arcs are the second kind), and a gap is a door when an arc touches its wall line, runs along its span and has a radius between 40 and 125 percent of the gap's width (one leaf, a pair of leaves, or a leaf beside a fixed panel). A straight stroke or a half circle written as a curve, a zigzag, a nearly full circle and an eighth of a circle are not swing arcs. An arc elsewhere on the sheet is not any gap's door.
- **A window is an opening that paired interior tracks confirm** (the rule the engine already had), counted as before in `ruleConfirmedWindows`.
- **Everything else is "not classified".** A bare gap, a sliding or folding door and an arch say nothing on their own, so none is guessed. Each opening's source note now says which of the three it is and why.
- **The scene counts them** (`doors`, `unclassifiedOpenings`; the windows are `ruleConfirmedWindows`; the three add up to `openings`), and the view says so in words under the model's header: "Openings: 3 (2 doors, 0 windows, 1 not classified). A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed." The status lines carry the same breakdown. An older scene without the counts shows only the plain count.
- Code: `engine/python/xray/plan_trace.py` (`door_arcs`, `_quarter_arc`, `_polyline_arc`, `_arc_on_gap`, `classify_openings`, the opening notes and the two summary counts), `src/studio/sourceBuilding.ts`, `src/studio/planTraceNotes.ts` (`openingsText`, `openingsNote`), `LiveWireframeViewer.tsx`. The coverage generator (`../2026-10-26-plan-coverage/matrix.mjs`) can now draw door swings on the house's openings.

## Proof

- **Matrix** (`../2026-10-26-plan-coverage/MATRIX.md`, now 66 plans, 41 read as drawn): the house with no door swings reports 3 openings, 0 doors, 3 not classified; with swings on one, two and all three openings it reports 1, 2 and 3 doors. Every other row is unchanged.
- **Real-plan guard** (counts only, nothing from the drawing kept): the owner's plan reads as before (sheet 6 picked automatically, 25 wall runs, 13 openings, 39 objects, 4 roof faces, 1:50 verified), and all 14 of its sheets give the same wall and opening counts and modes as before. Its 13 openings are now 1 door, 3 windows and 9 not classified. The sheet has four door-sized swing arcs, and only one of them sits on an opening the engine found, so the classifier finds one door; the rest are honestly not classified. This is a floor, not the real number of doors: the other three arcs are not on any opening the engine has detected (it has not detected the openings of those doors), which is a gap in opening detection and not in classification.
- **Python:** 131 tests in `test_plan_trace`, `test_plan_trace_protocol` and `test_source_wireframe` pass; new ones cover finding a swing arc as a curve (the hinge and the radius recovered) and as a run of short segments, the shapes that are not arcs, a door arc on the gap making a door and every other gap staying not classified, a pair of leaves, a single leaf of half the width, a wrong-size arc (30 and 190 percent of the width), an arc that is not on the wall line, and the scene's counts and notes adding up. Red runs, each piece undone alone and the file restored byte for byte: no door ever (4 tests fail); an arc need not be on the wall line (1); any radius (1); flattened arcs not read (1).
- **TypeScript:** `planTraceNotes.test.ts` (the breakdown with singular and plural, an older scene's plain count, the line shown with the model, both status lines using the breakdown).
- **Browser:** `browser/plan-openings.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). 3 checks at each size pass: no door swings gives "Openings: 3 (0 doors, 0 windows, 3 not classified)", swings on two gives "(2 doors, 0 windows, 1 not classified)", swings on all three gives "(3 doors, 0 windows, 0 not classified)", each with the sentence that a bare gap is not guessed. Evidence: `browser/plan-openings.json` (source commit 14ec5971, clean tree). Red runs (`browser/plan-openings-red-*.json`): the engine never saying door (the plan with swings on two still reports 0 doors, 3 not classified) and the view saying nothing about openings; each fails at the openings line.
- All 6 captures were opened and read (`runs/`): none, two and all three openings with swings, at both sizes. The line sits under the model's header, above the 3D view, at both sizes.

## Self-walk (edge cases tried)

- No arcs at all, one, two, three; an arc far from the wall line; arcs of the wrong size; a half circle, a nearly full circle, an eighth, a straight run and a zigzag drawn as swings: each gives the stated result.
- Not tried: a door drawn with its leaf line as well as its arc in one path (the whole path must fit one circle, so it would not be recognised); a double-swing (two-way) door; a door arc inside a window symbol; windows drawn without paired tracks (they stay not classified); doors on a tilted plan (wave 3).

## Limits

- Door classification needs a swing arc; sliding, folding and cavity doors and arches stay not classified. A window needs the paired interior tracks the engine already requires; a window drawn another way stays not classified.
- Door and window heights and sills are still assumptions; nothing here changes the 3D geometry or any takeoff quantity.
- On the owner's own plan only one of four door-sized arcs sits on a detected opening, so most doors there are counted as not classified until opening detection finds their gaps.
- No Jev review, and no production, native or hardware claim.
