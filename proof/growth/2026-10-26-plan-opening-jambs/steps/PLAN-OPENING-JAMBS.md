# Topic 4, wave 5d: a short wall piece at the open end of an opening is kept as wall so the opening can be framed

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). On the owner's plan the framing could not build 5 of the 13 openings ("it does not sit in or between wall pieces on one line, so there is no wall to put it in"): each is a window or door the engine found between short wall fragments, and the fragments (under the wall reader's 500 mm minimum) were dropped, so at that end of the opening there was no wall.

## What changed

- **`jamb_pieces`** (`engine/python/xray/plan_trace.py`): for each opening found, at an end where no wall band meets it, a short wall-painted piece that is on the opening's line (within 60 mm), whose edge meets the opening's end (within 60 mm) and which is at least 200 mm long (room for the jack and king studs the framing puts there) is kept as wall. It is kept only if the opening would then have wall at both ends: a wall run with a window needs wall each side, and an opening that still cannot be framed is better left as the opening it is. A piece already a wall band adds nothing.
- The kept piece's note says it was dropped at first for being short and is kept because it bounds an opening found on this sheet (wave 5b's tag-recovered pieces use the same note).
- A first version kept every touching piece. On the owner's plan that gave a 0.92 m wall run (a 610 mm window between pieces of 175 and 135 mm) that the framing refused and framed without its opening, so studs filled the window; the 200 mm and both-ends rules are what stop that.

## Proof

- **Real-plan guard** (counts only, nothing from the drawing kept; every sheet on its own): sheet 6 goes from 26 to 27 wall runs (the one jamb piece, 235 mm), 56 to 57 objects; openings (13: 4 doors, 8 windows, 1 not classified), roof faces and the 12 of 13 tags matched are unchanged. Sheet 12, the same walls without tags, goes from 25 to 26 wall runs. Every other sheet gives the same walls, openings and read mode as before. In the app the framing of sheet 6 goes from 598 to 611 parts and from 5 unframed openings to 4 (the recovered door's own 80 mm piece is noted as not framed both before and after): the 600 mm window beside the 235 mm piece is now framed, with its sill trimmer and the studs below it.
- **Matrix** (`../2026-10-26-plan-coverage/MATRIX.md`, 71 plans): regenerated; no row changes (the synthetic house has no short pieces).
- **Python:** 185 tests in `test_opening_tags`, `test_plan_trace`, `test_plan_trace_protocol` and `test_source_wireframe` pass; 6 new ones cover a piece kept at an end with no band when the other end has wall, pieces at both ends, nothing kept when an end would still have no wall, a piece too short or off the line or not meeting the end not being a jamb, an opening that already meets bands and a piece that is already a band adding nothing, and a scene keeping a 250 mm return beside a symbol window as wall. Red runs, each rule undone alone (`red-runs-python.txt`): no jamb ever kept (4 tests fail), a piece kept while the other end still has no wall (1), too short a piece (1), a piece off the line (1), a piece that does not meet the end (4), the opening's own bands ignored (3).
- No browser journey: the change adds a wall piece to some scenes and lets the existing framing build an opening; the framing of the owner's plan was run locally in the app (counts above), and the synthetic plans have no short pieces. The wave 5 and 5b journeys are unaffected by construction.

## Self-walk (edge cases tried)

- Both ends short, one end short and one band, one end with nothing, a piece 150 mm long, a piece 150 mm off the line, a piece 100 mm short of the end, a piece that is already a band, an opening already between bands.
- Not tried: two openings sharing one short piece between them (the piece is kept once, for the first); a short piece that is really a column or a fixture touching an opening's end.

## Limits

- Four openings on the owner's plan are still not framed: two have wall at only one end (a short piece with nothing beyond the opening), one sits between pieces too short for the studs (175 and 135 mm), and the recovered door's piece is 80 mm, under the framing's 100 mm minimum. They show in the 3D model as openings and the framing notes name them.
- The 200 mm figure is a rule of thumb for 90 mm studs, not read from the framing rules.
- No Jev review, and no production, native or hardware claim.
