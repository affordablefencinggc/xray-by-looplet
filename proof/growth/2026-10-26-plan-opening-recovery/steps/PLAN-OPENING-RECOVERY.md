# Topic 4, wave 5b: a window or door tag brings back an opening that sits beside a wall piece too short for the wall reader

No register row is ticked by this package (the PDF-to-3D chain has no row of its own). It follows wave 5 (`../2026-10-26-plan-opening-tags/steps/PLAN-OPENING-TAGS.md`), which left the owner's plan saying "2 doors are missing from this model": two door tags sat at no opening the engine had found.

## Why an opening was missed

The engine finds an opening as the gap between two collinear wall bands. A wall band shorter than 500 mm is dropped (nearly always a dimension tick or a hatch remnant), but beside a door or window the short return of a wall is exactly such a piece. With the return gone there is no second band, so there is no gap to see. On the owner's plan, sheet 6 has 25 such short wall-coloured pieces; one of them bounds a 916 mm door that a "870 @ 2040" tag points to.

## What changed

- **The short pieces are looked at only for a tag nothing was found for.** `short_wall_pieces` collects the wall-painted pieces of a wall's thickness (60 to 400 mm) shorter than 500 mm (a square one counts along both axes); `recover_tagged_openings` looks, for each unmatched tag, for the gap between two collinear wall pieces (the wall bands and these short pieces, at least one of them short) that: is 500 to 3600 mm wide and fits the tag's stated width (12 percent or 60 mm), lies within the tag's 1.5 m reach, is empty (no other piece stands in it) and does not overlap an opening already found. The nearest pair is settled first, one gap per tag. Nothing is recovered without a tag, so a sheet with no tags, and every sheet whose tags all found an opening, reads exactly as before.
- **The short piece beside it is kept as wall** (its note says it was dropped at first and is kept because it bounds a tagged opening), and the opening takes its kind, size and heights from the tag as in wave 5. The opening's note says it was found only because the tag points to it.
- **The view says so:** "12 of the 13 window and door tags on the sheet sit at an opening and give it its size. 1 of those openings was found only because a tag pointed to it: a wall piece beside it was too short for the usual reading. 1 tag sits away from every opening found, so 1 door is missing from this model." The scene carries `openingTags.recovered`; the assumptions say the same.
- Code: `engine/python/xray/plan_trace.py` (`short_wall_pieces`, `recover_tagged_openings`, `build_scene`), `opening_tags.py` (`distance_to_gap_mm` made public), `src/studio/sourceBuilding.ts`, `planTraceNotes.ts`, and the coverage generator (`../2026-10-26-plan-coverage/matrix.mjs`, a `shortReturn` variant).

## Proof

- **Real-plan guard** (counts only, nothing from the drawing kept): sheet 6 is still picked automatically from 10 checked sheets, 4 roof faces, 1:50 verified. Before this change it had 25 wall runs and 13 openings (3 doors, 8 windows, 2 not classified, 55 objects); now 26 wall runs and 14 openings (4 doors, 8 windows, 2 not classified, 57 objects; the one short piece is the new wall run). 12 of its 13 tags sit at an opening, 1 of them found only through its tag, and 1 door tag (820 @ 2040) still sits at no opening: the only candidates for it overlap openings already found, so nothing is invented. The framing stays at 598 parts; the recovered door's short piece is only 80 mm, under the framing's 100 mm minimum, so the framing notes list that piece and that door as not framed. Every other sheet of the plan gives the same walls, openings and read mode as before.
- **Matrix** (`../2026-10-26-plan-coverage/MATRIX.md`, now 71 plans, 45 read as drawn): the house with its top wall's left piece cut to a 353 mm return reads 7 walls and 2 openings with no tag (one opening missed) and 8 walls and 3 openings with a window tag beside the gap. Every other row is unchanged.
- **Python:** 164 tests in `test_opening_tags`, `test_plan_trace`, `test_plan_trace_protocol` and `test_source_wireframe` pass; 8 new ones cover no tag finding nothing, a tag finding the opening and keeping the short piece as wall, a tag of another width, a tag out of reach (2250 mm from a gap that fits), a gap the wall reader already found not being found twice, a piece standing in the gap, and short pieces on both sides. Red runs, each rule undone alone (`red-runs-python.txt`): recovery never running (2 tests fail), the short piece not kept as wall (2), a piece in the gap ignored (1), a found gap found again (1), any width (1), any distance (1), the short piece's note dropped (1).
- **TypeScript:** `planTraceNotes.test.ts` (the recovered sentence, singular and plural, absent at zero).
- **Browser:** `browser/plan-opening-recovery.mjs`, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(); 4 checks at each size pass: with no tag the view says "Openings: 2 (0 doors, 0 windows, 2 not classified)" and with the tag "Openings: 3 (0 doors, 1 window, 2 not classified). 1 of the 1 window and door tags on the sheet sit at an opening and give it its size. 1 of those openings was found only because a tag pointed to it ...", and the status line carries the same counts. Evidence: `browser/plan-opening-recovery.json` (source commit 20925f5f, clean tree). Red run (`browser/plan-opening-recovery-red-no-recovery.json`): recovery switched off, the tagged plan reports 2 openings and "1 tag sits away from every opening found"; it fails at the openings line.
- Captures (`runs/`, 4) were opened and read: with no tag the model has two openings (10 parts); with the tag it has a third, a window with glass and the wall under it (14 parts). The tablet captures have the line cut by the page scroll; the exact text is in the evidence. The red run stops at its first failed check, before any capture.

## Self-walk (edge cases tried)

- A tag with no short piece near it; a tag of the wrong width; a tag out of reach; a short piece that bounds an already-found gap; a piece inside the candidate gap; two short pieces either side; a sheet with no tags.
- Not tried: a recovered window with short pieces both sides on a rotated plan; two tags competing for two candidate gaps; a short piece that is itself part of a column or a fixture.

## Limits

- Only a tag can bring an opening back. An opening beside a short piece with no tag stays missed; on the owner's plan that includes any such door nobody tagged.
- A recovered opening whose short piece is under 100 mm (as on the owner's plan) is shown in the 3D model but not framed; the framing notes say so. Five other openings on that plan are not framed either (their neighbouring wall pieces do not meet them on one line), as before.
- One door tag on the owner's plan still has no opening, and the view says so.
- No Jev review, and no production, native or hardware claim.
