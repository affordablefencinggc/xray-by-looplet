# H-04 review fix: each benchmark row cites its own source (w-services, 2026-10-29)

Codex A's independent review (C:\repos\xray-coordination\review-2026-10-29\codex-t2.md, finding 2, medium): a zone stored one benchmark
reference, the heating citation first, and the comparison table printed it on both the heating and the cooling row, so a cooling figure could
be attributed to the heating benchmark's source.

Base: integration 0c23bdb0, branch `feature/services-review-fixes`.

## Code (commit fb88fbe39)

- `src/studio/industries/hvac/hvacLoads.ts`: each comparison (heating, cooling) carries its own benchmark's `sourceReference` (null when that
  benchmark is not given); the zone-wide `reference` is gone; the tolerance's source is kept as `toleranceSourceReference`.
- `src/studio/industries/hvac/HvacLoadsPanel.tsx`: the Benchmark source cell prints the row's own source; the Tolerance cell shows the
  tolerance's source, e.g. "2% (QA synthetic tolerance note)".
- Test (in the registered `src/studio/industries/hvac/ductForm.test.ts`): heating cited to "Winter schedule A", cooling to "Summer schedule
  B" (the review's input), tolerance to a third source: each row keeps its own; no zone-wide reference remains; with only a cooling benchmark
  the heating row has none; the panel's source cell is the row's own. The existing benchmark test now checks both rows' sources.
  - `tests/red-before-code.log`: red on today's code (2 failing: the new test, and the existing test's per-row source check).
  - `tests/red-fix-broken.diff` / `.log`: the cooling row made to borrow the heating source again: red.
  - `tests/green.log`: 22 of 22.

## Browser re-run (browser/hvac-loads.mjs)

A copy of proof/growth/2026-10-28-hvac-loads/browser/hvac-loads.mjs with three different sources (heating "QA synthetic winter benchmark A",
cooling "QA synthetic summer benchmark B", tolerance "QA synthetic tolerance note"); each comparison row must read exactly its own, and the
cooling row must not carry the heating source. A new capture, `loads-03b-benchmark-sources.png`, is taken after scrolling the comparison
table to its right edge with a real horizontal mouse wheel over it (the source column is off the right of the table otherwise).

- Green at code commit ecacce736 (the branch tip with all three fixes), clean source tree: `browser/hvac-loads.json`,
  `tests/browser-green.log`. PASS at desktop 1280x800 and tablet 834x1112, no browser errors. Rows at both sizes:
  "Z1 Heating 2120 2100 0.95% 2% (QA synthetic tolerance note) Matches QA synthetic winter benchmark A" and
  "Z1 Cooling 1960 1800 8.89% 2% (QA synthetic tolerance note) Differs QA synthetic summer benchmark B".
  Hand check: UA = 50 x 0.5 + 10 x 3 + 60 x 0.25 = 70 W/K; heating 70 x 20 + 1.2 x 30 x 20 = 1400 + 720 = 2120 W; cooling
  70 x 10 + 1.2 x 30 x 10 + 500 + 400 = 1960 W; |2120 - 2100| / 2100 = 0.95%; |1960 - 1800| / 1800 = 8.89%.
- Expected red with the fix broken (cooling borrows the heating source): `browser/hvac-loads-red.json`, `tests/browser-red.log`,
  RED-AS-EXPECTED at both sizes; `runs-red/desktop-1280x800/loads-03b-benchmark-sources.png` shows both rows citing "QA synthetic winter
  benchmark A".
- Captures read: all twelve in `runs/` and the red 03b capture above.
- Gates: `tests/gates.log` (shared by the three packages of this branch).

## Proposed register wording (H-04)

Add to the H-04 row (state unchanged, partial): "Review fix 2026-10-29 (Codex A finding 2): each benchmark comparison row now cites its own
benchmark's source and the tolerance's source; the cooling row could previously show the heating benchmark's citation. Re-run at desktop
1280x800 and tablet 834x1112 with three different sources, red when the cooling row borrows the heating source. Code commit `fb88fbe39`.
Proof: `proof/growth/2026-10-29-review-fix-H-04/README.md`."
