# Plan-to-3D coverage matrix (Topic 4, wave 0)

Synthetic plans only: the same house every time (8 wall segments, 3 openings, A3, printed `SCALE 1:100 @ A3`), one thing changed per row. Each plan goes straight through `python -m xray.plan_trace_protocol`.
Verdicts: **read** (8 walls and 3 openings, as drawn), **read with different counts** (some walls found, not the drawn numbers), **walls not found**, **refused** (the engine said no, with its words).
Regenerate: `node proof/growth/2026-10-26-plan-coverage/matrix.mjs` from the repository root. The numbers are the engine's, not hand-written.

## fill shade

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| fill grey 0 | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill grey 0.1 | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill grey 0.2 | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill grey 0.3 | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill grey 0.4 | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill grey 0.5 | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 0 dark filled shapes and 8 pale |
| fill grey 0.6 | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 0 dark filled shapes and 8 pale |
| fill grey 0.7 | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 0 dark filled shapes and 8 pale |
| fill grey 0.8 | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 0 dark filled shapes and 8 pale |
| fill grey 0.9 | refused | - | - | - | - | - | No walls were found. This sheet has no drawing lines or shapes to read. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. To go on, measure the plan in Takeoff, or  |

## wall thickness (black fill)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| fill 40 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill 60 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill 70 mm | read | 8 | 3 | poche | 69.8 | 1:100 (verified) |  |
| fill 90 mm | read | 8 | 3 | poche | 90 | 1:100 (verified) |  |
| fill 140 mm | read | 8 | 3 | poche | 140.1 | 1:100 (verified) |  |
| fill 212 mm | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill 300 mm | read | 8 | 3 | poche | 299.9 | 1:100 (verified) |  |
| fill 380 mm | read | 8 | 3 | poche | 379.9 | 1:100 (verified) |  |
| fill 400 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill 600 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |

## double line (gap = thickness)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| double 60 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 16 stroked-line shapes, 0 dark filled shapes and 0 pal |
| double 70 mm | read | 8 | 3 | outline | 69.8 | 1:100 (verified) |  |
| double 90 mm | read | 8 | 3 | outline | 90 | 1:100 (verified) |  |
| double 140 mm | read | 8 | 3 | outline | 140.1 | 1:100 (verified) |  |
| double 212 mm | read | 8 | 3 | outline | 212 | 1:100 (verified) |  |
| double 300 mm | read | 8 | 3 | outline | 299.9 | 1:100 (verified) |  |
| double 380 mm | read with different counts | 5 | 1 | outline | 379.9 | 1:100 (verified) |  |
| double 420 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 16 stroked-line shapes, 0 dark filled shapes and 0 pal |
| double 600 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 16 stroked-line shapes, 0 dark filled shapes and 0 pal |

## outline and hatch

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| outline 90 mm | read | 8 | 3 | outline | 90 | 1:100 (verified) |  |
| outline 212 mm | read | 8 | 3 | outline | 212 | 1:100 (verified) |  |
| outline 420 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| hatch 90 mm | read | 8 | 3 | outline | 90 | 1:100 (verified) |  |
| hatch 212 mm | read | 8 | 3 | outline | 212 | 1:100 (verified) |  |
| hatch 420 mm | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 573 stroked-line shapes, 0 dark filled shapes and 0 pa |

## single stroke (centre line, width in points)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| stroke 0.25 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 0.5 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 1 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 2 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 4 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 6 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke 12 pt | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |

## orientation (black fill, 212 mm)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| fill rotated 0 deg | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |
| fill rotated 15 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill rotated 30 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill rotated 45 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 0 stroked-line shapes, 8 dark filled shapes and 0 pale |
| fill rotated 90 deg | read | 8 | 3 | poche | 212 | 1:100 (verified) |  |

## orientation (double line, 212 mm)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| double rotated 15 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 16 stroked-line shapes, 0 dark filled shapes and 0 pal |
| double rotated 45 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 16 stroked-line shapes, 0 dark filled shapes and 0 pal |
| double rotated 90 deg | read | 8 | 3 | outline | 212 | 1:100 (verified) |  |

## orientation (single stroke, 6 pt)

| Case | Verdict | Walls | Openings | Mode | Thickness read (mm) | Scale | Engine said |
|---|---|---|---|---|---|---|---|
| stroke rotated 15 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke rotated 45 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |
| stroke rotated 90 deg | refused | - | - | - | - | - | A 1:100 scale was read, but no walls were found. Walls are read as dark filled bands 60 to 400 mm thick, or as pairs of parallel lines 60 to 400 mm apart. Page 1 has 8 stroked-line shapes, 0 dark filled shapes and 0 pale |

**Total:** 53 plans; 23 read as drawn, 30 not.
