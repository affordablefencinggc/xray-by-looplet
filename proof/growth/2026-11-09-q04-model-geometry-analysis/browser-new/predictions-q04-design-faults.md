# Q-04 design-faults journey: predictions written BEFORE any expected-red run (wk-r14, 2026-11-09)

Journey `browser-new/q04-design-faults-journey.mjs`, desktop 1280x800 and tablet 834x1112, one walk per size. Check ids are `stage:id`. Each break is ONE line in ONE source file (`src/studio/architect/modelCheck.ts`), run on its own,
the source restored byte for byte (blob hash compared) after it. Every check not named stays green, including S1, S2, S5, S6 and the S4 observation (the mesh check does not read modelCheck.ts).

## Break 1: duplicate-test-off (line 79: `const same = (near(a.a, b.a) && near(a.b, b.b)) || (near(a.a, b.b) && near(a.b, b.a));` becomes `const same = false;`)
A wall drawn twice is no longer recognised as a duplicate; it falls through to the "along the same line" branch and is reported as overlapping walls (overlap 4000 mm).
Red at both sizes (5): S3:the-four-kinds-are-listed (the kinds are overlapping-slabs, overlapping-walls twice, room-not-enclosed), S3:duplicate-names-both-walls-and-says-what-to-do and S3:duplicate-numbers-equal-the-arithmetic (no duplicate-wall finding, so the harness reads an empty text),
S3:overlap-names-both-walls-and-the-length and S3:overlap-numbers-equal-the-arithmetic (the first overlapping-walls finding in the list is now the EAST pair, not the north pair the check looks for).
Stay green: S3:count-line-says-four-problems (still four findings), S3:every-finding-says-what-to-do, S3 open room and slab checks.

## Break 2: slab-overlap-off (line 181: `const overlap = sharedArea(a.points, b.points);` becomes `const overlap = 0;`)
Overlapping slabs are never reported.
Red at both sizes (3): S3:count-line-says-four-problems ("3 problems"), S3:the-four-kinds-are-listed, S3:slab-overlap-names-both-slabs-and-the-areas.
Stay green: every other S3 check (the three findings left each carry an instruction).

## Break 3: clear-distance-wrong (line 150: `clear: Math.max(0, gap - wallThickness(other) / 2)` becomes `clear: gap`)
The open-room message quotes the full 250 mm as "clear of its face" instead of 150 mm.
Red at both sizes (1): S3:open-room-names-the-room-the-break-and-the-gap.
Stay green: everything else, including the kinds and the count line.

## Break 4: listed-area-counts-one-wall (line 89: `const listed = faceM2(a) + faceM2(b), drawn = ...` becomes `const listed = faceM2(a), drawn = ...`)
The wall-face numbers in the duplicate and overlap messages are wrong: duplicate "adds 10.80 m2 where 0.00 m2 is drawn", overlap "adds 16.20 m2 where 9.45 m2 is drawn".
Red at both sizes (2): S3:duplicate-numbers-equal-the-arithmetic, S3:overlap-numbers-equal-the-arithmetic.
Stay green: the names and kinds checks (the names and the overlap length in mm do not use the listed area).
