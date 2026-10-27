# T-08 Duplicate detection and exclusions: the overlap of two areas is measured exactly, with deductions taken out

Prepared for: the chief (xray-engine-ad). Worker: w-editor. Date: 2026-10-27.
Branch: feature/editor-area-overlap, clone C:\repos\xray-engine-w-editor, based on e6fe47a5.
Nothing here ticks a row or claims approval. Jev review is pending. No production, native or hardware claim.

## The row's named boundary, in one sentence

The register (2026-10-22) keeps T-08 partial because cross-view reconciliation and broader duplicate patterns (near-parallel lines, repeated schedule rows) are not
detected, and because the area overlap "is judged on the outer outlines only (deduction holes are ignored for the test) and is estimated on a 64 by 64 grid, so a pair
near the 50 percent line can fall either side of it".

This delivery closes the second part, the two named limits of the area test. It does not touch cross-view reconciliation or the broader patterns, so T-08 stays partial.

## What was wrong (measured)

1. The estimator erred in both directions near the half line (tests/old-grid-vs-exact.json, a verbatim copy of the removed code beside the new one):
   two equal squares shifted by (3, 48) share 50.44 percent and the grid estimated 49.95: **a possible duplicate went to the total unreviewed**.
   Shifted by (2, 49) they share 49.98 percent and the grid estimated 50.76: a clear pair was held. Shifted by (50.5, 0) they share 49.5 percent and the grid held them.
2. Deductions were ignored for the test. An area wholly inside another area's deduction was held against it (old share 1.0, true share 0), and an area that is
   only 25 percent on the frame of another was held as well. 5 of the 8 named cases change decision.
3. In the browser (red run, the previous takeoffItems.ts put back) the review listed "Slab 6 (19.91 m2) and Slab 5 (80.91 m2)", an area drawn wholly inside the other's
   deduction, and gave no entry for Slab 1 and Slab 2, which share 50.57 percent: red-state.png in runs-red/ for both viewports.

## What changed (commit 821f410a)

- New pure module src/studio/takeoffAreaOverlap.ts. Each area is its outline with its deductions cut out (polygon-clipping, already a dependency); the overlap is the area
  of what two regions share as a share of the smaller NET region. Input that cannot be measured (under three corners, a corner that is not a finite number) throws:
  it is never reported as zero overlap. Each area is turned into its region once, not once per pair.
- takeoffItems.ts: the 64 x 64 grid and its helpers are gone; areaCoverShare keeps its name and gains two optional hole arguments; detection carries each area's holes;
  a pair is held at "at least half" within 1e-9 (an overlap that is exactly half in mathematics comes out 1.1e-16 under 0.5 in floating point, test included); deduction
  corners count toward the existing 500-corner scan limit; an area that cannot be measured is held on its own through the existing scan-incomplete mechanism.
- Unchanged: the 0.5 threshold, the 60-area scan limit, review decisions and their binding fingerprints, both CSVs, the wording on screen.
- takeoffOverlapReview.ts: the comment now describes the measure.

## Tests (H0), and the red runs

- takeoffAreaDuplicates.test.ts went from 9 to 19 tests. New: exact shares (49.5, 50.5, exactly half), a pair the grid let through and one it held, an area inside a deduction,
  an area straddling a deduction (25 percent not held, exactly half held), the smaller NET area, symmetry on non-rectangular shapes, unmeasurable input throws,
  deduction corners count toward the limit, a deduction-bearing area still counts at its net quantity, a float-noise half.
- Written first: 7 of the 8 first new tests failed against the old code for the right reasons (the grid's 0.5156 for 0.495, holes ignored, no throw, corners not counted).
- tests/red-mutations.mjs: 9 of 9 breaks are caught, including the previous takeoffItems.ts put back (9 tests go red). Files restored, 19/19 afterwards.

## Browser journey (headless Chromium, desktop 1280x800 and tablet 834x1112)

browser/t08-exact-overlap.mjs. Green at clean commit 821f410a, 20 checks per viewport, 0 browser errors. With the real pointer it scales a sheet from its printed bar, adds one
area item and draws six areas (every corner a real press), one deduction (Add deduction, four corner presses, Finish trace), assigns them, and:

- every corner is an integer number of screen pixels from the plan's corner, so the stored shapes carry no rounding. The harness reads the STORED corners back and computes the
  shares by plain rectangle arithmetic (inclusion and exclusion for the deduction), never from the app: pair B 0.50567, pair C 0.60229, the area in the deduction 0 (identical at
  both viewports);
- by that arithmetic exactly two pairs are possible duplicates (B and C), and the Overlaps to review list shows exactly those two. The area inside the deduction is not listed;
- the item row says 4 measurements are held pending review; the summary CSV counts only the two areas that are not held, the deduction taken out of Slab 5: 100.822 m2 on desktop
  and 54.763 m2 on tablet (different screen scale), equal to the independent expectation to three decimals, with 4 held and 0 excluded;
- after a reload the same two pairs are listed (the answer is recomputed from the saved drawing).

Red run (browser/t08-exact-overlap.red.json): the previous takeoffItems.ts restored with git show; both viewports fail at "the review lists exactly those pairs" after 12 checks
(the drawing and the arithmetic are identical, only the list is wrong).

### Captures I opened and what I saw

- runs/*/01-six-areas-drawn.png: the synthetic sheet "SYNTHETIC T-08 - ROOM WITH OPENINGS" with the six areas: two overlapping rectangles top left (pair B), two below them (pair C), and on the
  right the large Slab 5 with its inner deduction outline and Slab 6 (highlighted, the last one drawn) inside it. Evidence layers show 6 measurements. Tablet shows 13.62 and 10.59 m2 areas.
- runs/*/02-areas-held-for-review.png: the Overlaps to review list with two "Review required" cards, "Slab 4 and Slab 3" and "Slab 2 and Slab 1" ("cover each other by at least half of the
  smaller one"), each with Open source region, Both are distinct, Exclude buttons. On the tablet the item row below reads "54.76 m2, 4 held pending overlap review; sheet quantities below are
  partial", Withheld, and Slab 1 is marked "Held - overlap review required".
- runs/desktop-1280x800/03-after-reload.png: the same two cards after a reload with the calibration still LOCKED. (runs/tablet-834x1112/03-after-reload.png is the same on the tablet.)
- runs-red/*/red-state.png: the previous code's list: "Slab 6 (19.91 m2) and Slab 5 (80.91 m2)" and "Slab 3 and Slab 4", nothing for Slab 1 and Slab 2.
- runs/*/summary.csv: the summary CSV, saved as plain ASCII (the app writes a byte order mark and a superscript two).

## Gates

tests/gates.txt has the numbers. Source tests 4460 (4459 pass, 0 fail, 1 skipped), tsc 0, build 0, planning 34/34, proof-expiry 15 verified current / 0 expired / 0 unpinned.
Python engine suite not run (no engine/python change). Cost (tests/timing.json): per pair on 500-corner areas the old grid took 6.21 ms and the exact clip 0.95 ms; the worst case the limits
allow (60 areas of 500 corners, all overlapping) takes about 1.6 s, and 60 four-corner areas about 39 ms.

## Rows made stale (they still say partial)

T-08 (this row). No other row became stale because of this branch, and no verified row expires. I re-proved nothing.

## Limits

- T-08 stays partial: no cross-view reconciliation (a quantity measured on a plan and again from a section), no near-parallel line or repeated schedule-row detection. Overlap is still judged
  only between areas of the same takeoff item on the same sheet.
- The scan limits are unchanged (60 areas per item and sheet, 500 corners) except that an area's deduction corners now count toward the 500.
- "An area that cannot be measured is held on its own" is a defensive path: the schema and the earlier filters already refuse non-finite corners, so nothing a person can save reaches it today.
  It is covered at the function level (areaCoverShare throws), not end to end through the review list.
- A self-crossing outline is clipped with polygon-clipping's even-odd handling (the old estimator used even-odd ray casting too); I did not try to draw one in the browser.
- The journey is laid out in integer pixels because a tap within 12 px of an existing corner or edge selects it instead of adding a corner. That is existing behaviour: a person re-tracing
  a room almost exactly over an existing trace, the classic duplicate, selects the first trace rather than drawing a second, unless the corners land more than 12 px away.
- Headless Chromium only, two sizes. Synthetic sheet only.

## Proposed register wording (the chief applies it; I do not edit the register)

T-08 Duplicate detection and exclusions. Keep State: partial. Proposed text for the end of the row:

  The overlap of two area measurements is now measured exactly: each area is its outline with its deduction holes cut out, the two regions are clipped against each other, and two areas
  on the same sheet and takeoff item are held for review when they share at least half of the smaller net area (within 1e-9). This replaces a 64 by 64 grid estimate over the outer outlines:
  two equal squares sharing 50.44 percent were let through and ones sharing 49.98 percent were held, and an area drawn inside another's deduction was held against it. A deduction now counts
  toward the 500-corner scan limit, and an area that cannot be measured is held on its own and never read as no overlap. In the browser at both viewports with real pointer events (six areas
  and one deduction drawn corner by corner, stored corners read back and the shares computed by rectangle arithmetic): the review lists exactly the two pairs that arithmetic says share at least
  half (50.57 and 60.23 percent) and not the area inside the deduction, the summary CSV counts the two unheld areas at the independent expectation, the same pairs are held after a reload, and a
  red run against the previous takeoffItems.ts lists the wrong pairs. Code commit 821f410a.
  Remaining: Partial: cross-view reconciliation (a quantity measured on a plan and again from a section or elevation) and broader duplicate patterns such as near-parallel lines or repeated
  schedule rows are still not detected. Areas are compared only within one takeoff item and sheet, and the scan limits stay at 60 areas and 500 corners (the corners now include deduction corners). Nothing was printed or priced
  from this; no production, native or hardware claim.

## Collisions, questions, things outside my slice

- Collision: w-storage holds TakeoffItemsView.tsx on the board. I did not need it: the on-screen sentence ("cover each other by at least half of the smaller one") stays true.
- OWNER-QUESTION: none. Choices I made that are easy to change: the 1e-9 tolerance (takeoffItems.ts, AREA_SHARE_TOLERANCE) and counting deduction corners toward the 500 limit.
- Outside my slice, not fixed: in the Takeoff plan preview the floating zoom bar covers the lowest ~55 px of the plan and the Scope button covers its top-right corner, so a point cannot be
  placed there with the pointer (the harness refuses such taps by checking what the browser would hit).
- For T-05: the measured takeoff already has a Roof plane family with a pitch, a rise direction, a "Projected net area" and a "True roof surface" (SourceAreaEditor.tsx and
  sourceAreaMeasurement.ts), so the register's T-05 remaining text ("slope or elevation quantity in the measured takeoff still do not distinguish the two") may be out of date. I will read it
  properly when I take T-05.
