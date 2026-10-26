# Topic 4, wave 5c: one window reported twice is one opening

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). An overlay of the owner's plan (drawn locally, not kept) showed the ensuite's west window counted twice: the paired-line reader found it as a 600 mm window (with window evidence, and a window tag matched to it) and the symbol reader found it again as an 830 mm "opening" 148 mm off the wall line, which the view then called "not classified". Two openings were reported where there is one.

## What changed

- **`merge_gaps` now also drops a displaced duplicate** (`_drop_displaced_duplicates`, `engine/python/xray/plan_trace.py`): of two reports on the same axis whose lines are within 200 mm of each other and which share at least 80 percent of the narrower one's stretch, it keeps the one with window evidence (paired interior lines), else the wider. Gaps on the same line (within 30 mm) still merge exactly as before, keeping the widest. Two openings on parallel walls, side by side, or a little off the line with only a small overlap are both kept.
- Nothing else changes: no scene field, no wording, no TypeScript.

## Proof

- **Real-plan guard** (counts only, nothing from the drawing kept; every sheet requested on its own, before and after): sheet 6 goes from 14 openings (4 doors, 8 windows, 2 not classified) to 13 (4 doors, 8 windows, 1 not classified), 57 objects to 56, the 26 wall runs, 4 roof faces and 12 of 13 tags matched unchanged. Sheet 12, the same walls without tags, goes from 13 openings (1 door, 3 windows, 9 not classified) to 12 (1, 3, 8). Every other sheet (2, 5, 7 to 11, 13) gives the same walls, openings and read mode as before; sheets 1, 3, 4 and 14 still need a scale.
- **Matrix** (`../2026-10-26-plan-coverage/MATRIX.md`, 71 plans, 45 read as drawn): regenerated; every row and verdict is identical (only the run timings differ).
- **Python:** 168 tests in `test_opening_tags`, `test_plan_trace`, `test_plan_trace_protocol` and `test_source_wireframe` pass; 4 new ones cover a symbol beside the wall and the window in it being one opening with the window kept (in either report order), the wider report kept when neither has window evidence, openings on different walls or side by side not being duplicates (a parallel wall 1.2 m away, a neighbour overlapping by a tenth, 260 mm off the line), and gaps on one line merging as before. Red runs, each rule undone alone (`red-runs-python.txt`): duplicates never dropped (2 tests fail), the wider report always winning (1), any distance between lines counting (1), any touching counting as overlap (1).
- No browser journey: the change only removes a double count, which the real-plan guard and the tests show; the view's openings line is unchanged in wording, and wave 5's journeys (`../2026-10-26-plan-opening-tags/browser/`) and wave 5b's (`../2026-10-26-plan-opening-recovery/browser/`) are unaffected by construction (their synthetic plans have no displaced duplicate).

## Self-walk (edge cases tried)

- The two reports in either order; with and without window evidence; far wall; side by side; off the line by 260 mm; same-line gaps of different widths.
- Not tried: three reports of one opening; a duplicate that is a door rather than a window (the symbol reader reports door symbols the same way, so it follows the same rule); a plan whose genuinely separate openings sit within 200 mm of one line and overlap along 80 percent of their length (for example two windows in a bay with a 150 mm cavity, which would now count as one).

## Limits

- The 200 mm and 80 percent figures are set from this one plan (148 mm apart, fully overlapping); they are not a general measurement.
- Which report is kept follows the evidence, not the geometry: the kept opening keeps its own width and position.
- No Jev review, and no production, native or hardware claim.
