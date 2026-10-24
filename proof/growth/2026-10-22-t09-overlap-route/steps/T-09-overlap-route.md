# T-09 Chrome-walk finding: markers one unit apart block the comparison

Finding (proof/growth/2026-10-24-chrome-checklist, row T-09): the seeded fixture markers one unit apart tripped the T-08 overlap gate ("Resolve every overlapping measurement before comparing"), and on the earlier issue (P1) the overlaps could not be resolved from Takeoff.

## Verdict: the T-08 gate is a fair refusal; it was not loosened

- Markers one source unit apart are inside the gate's 5-unit duplicate distance (about 2 mm on paper), so two markers on the same count item that close are exactly what the T-08 gate exists to hold for a person to decide. The seeded fixture (`proof/growth/2026-10-19-revision-quantity-comparison/evidence-r4/synthetic-ui-fixture.json`) was written before that gate existed and places its markers at x = 1, 2, 3, 4 on y = 1. The unit-test fixture in `revisionQuantityComparison.test.ts` was already respaced to 50 units by the T-08 marker slice for the same reason. So the refusal is correct and the fixture is stale.
- There was one real defect next to it, not in the gate: for an issue that is not the drawing's current issue, Takeoff is paused, so the overlap review panel is not shown there, while the comparison still said only "Resolve every overlapping measurement before comparing". Nothing told the person where to resolve it. The way out already existed (Set as current issue on that issue, review in Takeoff, set the right issue current again) but was undiscoverable.

## Change

- `src/studio/revisionTakeoffEvidence.ts`: when the blocked issue is not the current issue, the refusal says it is an earlier issue, that Takeoff is paused there, and names the route. The current issue keeps the plain wording. The gate itself, the 5-unit distance and what counts as resolved are unchanged.
- `src/studio/sourceDrawingRegister.css`: the coverage row's text column keeps at least 16rem. The longer refusal exposed that the text column could shrink to one character per line (visible in the first capture of this run before the fix), which would have made any long reason unreadable.
- `src/studio/revisionQuantityComparison.test.ts`: a test for the two wordings and for clear-distance markers not being refused.

## Evidence

At desktop 1280x800 and tablet 834x1112 with real clicks, the browser journey seeds the old fixture and then: reads P1's refusal (earlier-issue wording, readable width); opens P1 in Measure and finds no overlap review (the dead end); sets P1 current, reviews its 4 overlap pairs as distinct; sets P2 current, reviews its 2 pairs; confirms coverage on both issues; and runs Compare quantities, which reconciles (fence +2 m, new fixtures +2 ea). Break on purpose: with the plain wording restored the unit test and the harness fail (tests/red-message-not-actionable.log); with the text column allowed to shrink again the harness fails (tests/red-copy-column-squeezed.log). tsc clean, full src suite 0 failures, smoke gate 90 screens with 0 problems.

Limits: the route is manual and takes several steps; this change makes it findable, not shorter. T-09 and T-08 keep their register states; no register text was edited. The old fixture stays as it is (its pinned proof depends on it); it is re-spaced only inside this run's seeded data by reviewing the overlaps, not by editing the file. Verified in the live development browser at the two viewports only; Jev review is pending.
