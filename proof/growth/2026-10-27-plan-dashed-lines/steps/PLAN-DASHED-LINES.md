# A dashed line and a band drawn inside a longer wall are not read as walls

No register row is ticked by this package. Found by opening the one real garage plan that is tracked in this repository, `engine/fixtures/shed-manners-aline.pdf` (a public fixture: a 16 m by 9 m shed with dashed portal lines), which the plan trace read as 59 wall runs (980 framing parts) when it has 4 outer walls and one portal line.

## What was wrong

- Its dashed portal lines are rows of equal short bands end to end (600 mm long, 70 mm thick, 800 mm pitch): 44 of them in four columns, each read as a wall.
- A fifth column of 10 pieces lay inside the right end wall (the same wall drawn again; they were not merged because they sit 30 mm off its line).
- The existing regular-array filter only catches stacked parallel bands (stair treads, hatching), not collinear dashes, and a merged band keeps its first piece's rectangle, so a containment test on that rectangle fails.

## What changed (`engine/python/xray/plan_trace.py`)

- `drop_dashed_lines`: DASH_MIN_PIECES (4) or more short bands (up to 1,500 mm) end to end on one line, of near-equal length (within 20 percent) and pitch (within 25 percent), all thinner than 0.6 of the plan's wall thickness, are dropped. The plan's wall thickness is the median thickness of the bands longer than a dash; a sheet with no such band keeps everything. A row of wall piers between identical windows is as thick as the wall and stays.
- `drop_contained_bands`: a band lying wholly inside a longer band (within 60 mm) is dropped as the same wall drawn again. Each band's box is rebuilt from its line, ends and thickness. Two equal bands over each other are both kept.
- Both are counted in the existing `excludedRegularArray`. No schema or view text changed, so the person is not told about them.

## Proof

- **Python:** `DashedLineTests` (7) and `ContainedBandTests` (7) in `engine/python/xray/test_plan_trace.py`: a dashed line of 8 thin pieces is dropped and counted; the house alone reads as before; pieces as thick as the walls stay; 3 pieces stay; uneven pitch stays; uneven length stays; 2.4 m pieces stay; a piece inside a wall is dropped; a row of pieces inside it is dropped; a piece over the far end of a wall of several pieces is dropped; a wall that only touches another stays; one that sticks out sideways by 141 mm or past the end stays; two equal pieces over each other stay. The whole engine suite: 400 tests OK (1 skipped).
- **Red runs:** 11 rules undone alone, each fails at least one test (`steps/red-runs.txt`); two of them first failed 0 tests (the 500 mm containment tolerance and the longer-band guard), which showed two tests were missing, and both were added.
- **Coverage matrix:** all 83 plans re-run and compared field by field with the committed matrix (verdict, walls, openings, doors, windows, mode, thickness, scale, tags, dimension check): nothing changed.
- **Public sample sets** (every readable sheet of `public/models/ruffles` and `public/models/crown-wharf`, before and after): the sheets chosen as plans are unchanged. Wall counts fell on 7 Ruffles sheets that read as hundreds of "walls" (roof sheeting and hatching: 477 to 463, 531 to 515, 722 to 685, 237 to 220, 188 to 171, 151 to 147, 84 to 81) and on one Crown Wharf sheet (254 to 246 walls, 14 to 15 openings: the one case where an opening count rose).
- **The owner's real plan** (counts only, run locally): sheet 6 still reads 27 wall runs, 14 openings (5 doors, 8 windows), 58 objects and 4 roof faces; sheet 12 still reads 26 walls and 12 openings.
- **Browser:** `browser/dashed-lines.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(), the public shed opened by path; 3 checks at each size pass: the shed reads as 5 wall runs (it was 59), the framing is 392 parts (it was 980), and the printed dimensions still agree with the model. Evidence `browser/dashed-lines.json` (source commit recorded in it, clean tree). Two browser red runs fail as expected: dashed lines kept (29 wall runs) and contained bands kept (15 wall runs).
- All 4 captures were opened and read (`runs/`): the 2D source lines with the header "5 wall runs", and the Plan view of the traced walls (the outline and its one interior portal line, no ladder of dashes).

## Limits

- The shed still reads 0 openings: its three roller doors (D0, D1, D2) and its personal access door (D3) are drawn as dashed bays and marked by door marks and an opening schedule that is not read, so the model has no doors. Reading marks with a schedule is a separate piece of work.
- Its interior portal line is still counted as a wall (a double line 150 mm thick).
- The thinness rule depends on the sheet having bands longer than a dash; a plan of only short thin pieces is left as it was.
- Dashes dropped are not told to the person.
- No Jev review, and no production, native or hardware claim.
