# Plan-to-3D coverage matrix (Topic 4, wave 0)

Synthetic plans only: the same house every time (8 wall segments, 3 openings, A3, printed `SCALE 1:100 @ A3`), one thing changed per row. Each plan goes straight through `python -m xray.plan_trace_protocol`.
Verdicts: **read** (8 walls and 3 openings, as drawn), **read with different counts** (some walls found, not the drawn numbers), **walls not found**, **asks for a wall thickness** (single lines: the engine asks the person how thick the walls are and suggests the drawn line weight when it is a usable thickness), **refused** (the engine said no, with its words).
Regenerate: `node proof/growth/2026-10-26-plan-coverage/matrix.mjs` from the repository root. The numbers are the engine's, not hand-written.

## fill shade

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| fill grey 0 | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill grey 0.1 | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill grey 0.2 | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill grey 0.3 | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill grey 0.4 | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill grey 0.5 | read | 8 | 3 (0 / 0 / 3) | tinted | 212 | 1:100 (verified) | - |  |
| fill grey 0.6 | read | 8 | 3 (0 / 0 / 3) | tinted | 212 | 1:100 (verified) | - |  |
| fill grey 0.7 | read | 8 | 3 (0 / 0 / 3) | tinted | 212 | 1:100 (verified) | - |  |
| fill grey 0.8 | read | 8 | 3 (0 / 0 / 3) | tinted | 212 | 1:100 (verified) | - |  |
| fill grey 0.9 | refused | - | - | - | - | - | - | No walls were found. This sheet has no drawing lines or shapes to read. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. To  |

## wall thickness (black fill)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| fill 40 mm | refused | - | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line  |
| fill 60 mm | refused | - | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line  |
| fill 70 mm | read | 8 | 3 (0 / 0 / 3) | poche | 69.8 | 1:100 (verified) | - |  |
| fill 90 mm | read | 8 | 3 (0 / 0 / 3) | poche | 90 | 1:100 (verified) | - |  |
| fill 140 mm | read | 8 | 3 (0 / 0 / 3) | poche | 140.1 | 1:100 (verified) | - |  |
| fill 212 mm | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill 300 mm | read | 8 | 3 (0 / 0 / 3) | poche | 299.9 | 1:100 (verified) | - |  |
| fill 380 mm | read | 8 | 3 (0 / 0 / 3) | poche | 379.9 | 1:100 (verified) | - |  |
| fill 400 mm | read | 8 | 3 (0 / 0 / 3) | thick | 400.1 | 1:100 (verified) | - |  |
| fill 450 mm | read | 8 | 3 (0 / 0 / 3) | thick | 450.1 | 1:100 (verified) | - |  |
| fill 600 mm | read | 8 | 3 (0 / 0 / 3) | thick | 600.1 | 1:100 (verified) | - |  |
| fill 700 mm | refused | - | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line  |

## double line (gap = thickness)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| double 60 mm | asks for a wall thickness | - | - | - | - | - | - | 16 single lines; suggests nothing |
| double 70 mm | read | 8 | 3 (0 / 0 / 3) | outline | 69.8 | 1:100 (verified) | - |  |
| double 90 mm | read | 8 | 3 (0 / 0 / 3) | outline | 90 | 1:100 (verified) | - |  |
| double 140 mm | read | 8 | 3 (0 / 0 / 3) | outline | 140.1 | 1:100 (verified) | - |  |
| double 212 mm | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |
| double 300 mm | read | 8 | 3 (0 / 0 / 3) | outline | 299.9 | 1:100 (verified) | - |  |
| double 380 mm | read with different counts | 5 | 1 (0 / 0 / 1) | outline | 379.9 | 1:100 (verified) | - |  |
| double 420 mm | asks for a wall thickness | - | - | - | - | - | - | 16 single lines; suggests nothing |
| double 600 mm | asks for a wall thickness | - | - | - | - | - | - | 16 single lines; suggests nothing |

## outline and hatch

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| outline 90 mm | read | 8 | 3 (0 / 0 / 3) | outline | 90 | 1:100 (verified) | - |  |
| outline 212 mm | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |
| outline 420 mm | refused | - | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line  |
| hatch 90 mm | read | 8 | 3 (0 / 0 / 3) | outline | 90 | 1:100 (verified) | - |  |
| hatch 212 mm | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |
| hatch 420 mm | refused | - | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as filled bands 60 to 600 mm thick (dark, or tinted when a few share one tint), or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 573 stroked-lin |

## single stroke (centre line, width in points)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| stroke 0.25 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests nothing |
| stroke 0.5 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests nothing |
| stroke 1 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests nothing |
| stroke 2 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 71 mm |
| stroke 4 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 141 mm |
| stroke 6 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 212 mm |
| stroke 12 pt | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests nothing |

## single stroke with a typed wall thickness (212 mm)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| stroke 0.5 pt, typed 212 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 212 | 1:100 (verified) | - |  |
| stroke 6 pt, typed 212 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 212 | 1:100 (verified) | - |  |
| stroke 12 pt, typed 212 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 212 | 1:100 (verified) | - |  |

## single stroke with a typed wall thickness (varied)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| stroke 2 pt, typed 60 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 60 | 1:100 (verified) | - |  |
| stroke 2 pt, typed 150 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 150 | 1:100 (verified) | - |  |
| stroke 2 pt, typed 300 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 300 | 1:100 (verified) | - |  |
| stroke 2 pt, typed 400 mm | read | 8 | 3 (0 / 0 / 3) | stroke | 400 | 1:100 (verified) | - |  |

## openings (door swings drawn on the gaps)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| no door swings | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| door swings on 1 of 3 gaps | read | 8 | 3 (1 / 0 / 2) | poche | 212 | 1:100 (verified) | - |  |
| door swings on 2 of 3 gaps | read | 8 | 3 (2 / 0 / 1) | poche | 212 | 1:100 (verified) | - |  |
| door swings on all 3 gaps | read | 8 | 3 (3 / 0 / 0) | poche | 212 | 1:100 (verified) | - |  |

## openings (window and door tags beside the gaps)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| no tags | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| tags on all 3 gaps | read | 8 | 3 (1 / 2 / 0) | poche | 212 | 1:100 (verified) | 1 read, none agrees |  |
| tags on 2 gaps and a tag away from every gap | read | 8 | 3 (0 / 2 / 1) | poche | 212 | 1:100 (verified) | - |  |

## openings (a short wall piece beside the gap)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| short return, no tags | read with different counts | 7 | 2 (0 / 0 / 2) | poche | 90 | 1:100 (verified) | - |  |
| short return, a tag beside the gap | read | 8 | 3 (0 / 1 / 2) | poche | 90 | 1:100 (verified) | - |  |

## openings (marks and an opening schedule)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| marks beside the gaps, no schedule | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| schedule and a mark on all 3 gaps | read | 8 | 3 (1 / 2 / 0) | poche | 212 | 1:100 (verified) | - |  |
| schedule, marks on 2 gaps and a mark away from every gap | read | 8 | 3 (1 / 1 / 1) | poche | 212 | 1:100 (verified) | - |  |
| schedule and printed size tags (the tags win) | read | 8 | 3 (1 / 2 / 0) | poche | 212 | 1:100 (verified) | 1 read, none agrees |  |

## orientation (black fill, 212 mm)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| fill rotated 0 deg | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill rotated 15 deg | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill rotated 30 deg | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill rotated 45 deg | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| fill rotated 90 deg | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |

## orientation (double line, 212 mm)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| double rotated 15 deg | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |
| double rotated 45 deg | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |
| double rotated 90 deg | read | 8 | 3 (0 / 0 / 3) | outline | 212 | 1:100 (verified) | - |  |

## orientation (single stroke, 6 pt)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| stroke rotated 15 deg | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 212 mm |
| stroke rotated 45 deg | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 212 mm |
| stroke rotated 90 deg | asks for a wall thickness | - | - | - | - | - | - | 8 single lines; suggests 212 mm |

## a block at another angle beside the house (black fill, 212 mm)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| house and block turned 0 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| house and block turned 15 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| house and block turned 30 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| house and block turned 45 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| house and block turned 60 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| house and block turned -20 deg | read | 12 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |

## a roof plan of parallel strokes after the plan (90 mm walls)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| floor plan and a roof plan of 1200 strokes | read | 8 | 3 (0 / 0 / 3) | poche | 90 | 1:100 (verified) | - |  |
| floor plan and a roof plan of 2400 strokes | read | 8 | 3 (0 / 0 / 3) | poche | 90 | 1:100 (verified) | - |  |

## dimension strings printed on the sheet

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| the overall dimensions printed beside the house (22580 and 15520) | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | agrees: width, depth |  |
| two printed dimensions that are not the house's (18000 and 9000) | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | 2 read, none agrees |  |

## a door against a corner (90 mm walls)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| corner door with its tag | read | 7 | 3 (1 / 0 / 2) | poche | 90 | 1:100 (verified) | - |  |
| corner door with no tag | read with different counts | 7 | 2 (0 / 0 / 2) | poche | 90 | 1:100 (verified) | - |  |

## openings (glazing lines drawn across the gap)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| 1500 mm gap, no lines | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| 1500 mm gap, 4 lines jamb to jamb | read | 8 | 3 (0 / 1 / 2) | poche | 212 | 1:100 (verified) | - |  |
| 1500 mm gap, 3 lines jamb to jamb | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| 1500 mm gap, 4 lines that run on 10 pt past both jambs | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| 3000 mm gap, 4 lines jamb to jamb (a sliding door's width) | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| 1500 mm gap, 4 lines and a printed window tag (the tag wins) | read | 8 | 3 (0 / 1 / 2) | poche | 212 | 1:100 (verified) | - |  |
| 1500 mm gap with 4 lines, and 4 lines across the 2822 mm bottom gap | read | 8 | 3 (0 / 1 / 2) | poche | 212 | 1:100 (verified) | - |  |

## openings (shorthand tags beside the gaps)

| Case | Verdict | Walls | Openings (door / window / not classified) | Mode | Thickness read (mm) | Scale | Sheet dimensions | Engine said |
|---|---|---|---|---|---|---|---|---|
| shorthand on all 3 gaps (12-28asw, 21-28SD, 09-33asw) | read | 8 | 3 (1 / 2 / 0) | poche | 212 | 1:100 (verified) | - |  |
| a roller door and a sliding window, the third gap untagged | read | 8 | 3 (1 / 1 / 1) | poche | 212 | 1:100 (verified) | - |  |
| a width and CSD on the next line (2800 CSD), a window beside the second gap | read | 8 | 3 (1 / 1 / 1) | poche | 212 | 1:100 (verified) | 1 read, none agrees |  |
| codes that map to nothing (21-28R, 12-28xyz, 09-33 R) | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| a printed size tag and shorthand on the same sheet (the printed tag wins) | read | 8 | 3 (0 / 1 / 2) | poche | 212 | 1:100 (verified) | - |  |
| a shorthand tag away from every gap | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |
| a shorthand tag beside a gap a short wall piece hides (no gap is made from it) | read with different counts | 7 | 2 (0 / 0 / 2) | poche | 90 | 1:100 (verified) | - |  |
| a schedule with marks and a shorthand note on the same sheet (the schedule wins) | read | 8 | 3 (1 / 2 / 0) | poche | 212 | 1:100 (verified) | - |  |
| a shorthand tag of another width beside a gap (counted beside, not missing) | read | 8 | 3 (0 / 0 / 3) | poche | 212 | 1:100 (verified) | - |  |

**Total:** 103 plans; 80 read as drawn, 23 not.
