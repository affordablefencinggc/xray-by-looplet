# T-09 re-proof, 2026-10-28 (w-reprove)

Row: **T-09 Revision quantity comparison** - Additions, removals and changed
quantities reconcile prior issue.

Why: the ticked row named no code commit (`no-pin`). Daniel's decision of
2026-10-28: re-run on current code and pin, or send back to partial.

Result: **PASS**, after a fixture change that the current app requires
(stated below).

## What was run

- Code commit `6bdf2f330` (integration tip); runs made at branch commit
  e20c73b1, which differs only by proof files (`git status -- src` empty).
  Clone `C:\repos\xray-engine-w-reprove`. Own vite dev server on 127.0.0.1:8137.
- Harness: `browser/browser-check.mjs`, a copy of
  `proof/growth/2026-10-19-revision-quantity-comparison/evidence-r4/browser-check.mjs`.
  Changes: fixture from this package; outputs, viewport and app URL from the
  environment (OUT, VW/VH, BASE); installed Chrome; the old 390x844 overflow
  check now runs at each run's own size. Assertions otherwise unchanged
  (28 per run). The project is seeded into browser storage as in the
  original; the coverage check boxes, Confirm reviewed item coverage, Compare
  quantities and both Review in Measure buttons are real clicks.
- Commands (exit 0 both, 2026-10-28 14:33):
  `OUT=proof/growth/2026-10-28-reprove-T-09/runs/desktop-1280x800 VW=1280 VH=800 BASE=http://127.0.0.1:8137/ node proof/growth/2026-10-28-reprove-T-09/browser/browser-check.mjs`
  and the same with `runs/tablet-834x1112`, `VW=834 VH=1112`.
  Results: `runs/<size>/browser-results.json` ("result": "PASS", 0 console
  and 0 page errors); logs `runs/<size>/run.log`.

## Fixture change (plainly)

With the original 10-19 fixture both runs FAILED at the first step: the
prior issue read "This earlier issue has overlapping measurements that still
need review ..." and offered no coverage check boxes. Bisected in node with
the app's own `revisionTakeoffAssessment`: the cause is the count markers,
which the old generator placed 1 source unit apart; since 10-19 the app holds
markers closer than `MARKER_DUPLICATE_DISTANCE` (5 units) as possible
duplicate counts for review. That is intended app behaviour (5 units is a
pixel-off double click), not a defect, so the fixture was corrected:
`fixture/make-synthetic-ui-fixture.mjs` (a copy of the old generator) puts the
markers 100 units apart; runs, lengths, counts, items, assignments and
register commands are unchanged. `fixture/synthetic-ui-fixture.json` is its
output (its drawing id is random per generation).

## Numbers checked by hand (scale 1 unit = 1 m, shown in Measure)

| Item | Prior | Current | Expected change | Shown |
|---|---|---|---|---|
| Boundary fence | 10 m | 12 m | +2 m changed | +2 m changed |
| New divider | 0 m | 3 m | +3 m added | +3 m added |
| Removed return | 4 m | 0 m | -4 m removed | -4 m removed |
| Unchanged run | 5 m | 5 m | 0 m unchanged | 0 m unchanged |
| Yard area | 4 x 5 = 20 m2 | 4 x 6 = 24 m2 | +4 m2 | +4 m2 changed |
| Yard perimeter | 2(4+5) = 18 m | 2(4+6) = 20 m | +2 m | +2 m changed |
| New fixtures | 0 ea | 2 ea | +2 ea added | +2 ea added |
| Removed fixtures | 3 ea | 0 ea | -3 ea removed | -3 ea removed |
| Unchanged fixtures | 2 ea | 2 ea | 0 unchanged | 0 ea unchanged |

The result names both issues with their document ids and SHA-256. Review
prior issue in Measure opened P1 in the same project (lineage NOT CURRENT,
measurement paused) without changing the registered current issue (P2); the
old comparison cleared; Review current issue opened P2 and kept P2 current.

## Captures (all 10 opened and inspected)

`runs/<size>/revision-comparison-top.png`, `-bottom.png`, `revision-comparison.png`,
`revision-comparison-full.png` (the table above, both hashes, both Review
buttons; at tablet the confirmed coverage boxes above it) and
`review-prior-issue-measure.png` (full-page capture of P1 in Measure; the
lower part of the image is empty page background because the workspace is a
fixed layout).

## Code the behaviour depends on

The row's list plus `src/studio/takeoffItems.ts` and
`src/studio/takeoffOverlapReview.ts` (the overlap and duplicate-marker hold
that gates the comparison).

## Proposed register text (append to the T-09 row)

Code commit `6bdf2f33`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-28-reprove-T-09/README.md`.

## Limits

Synthetic SVG issues seeded into storage (not imported through the file
chooser); compares recorded quantities, does not extract geometry changes.
Headless Chrome. No production, native, hardware or customer-data claim. Jev
review pending; not an approval.
