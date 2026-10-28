# T-08 review fixes: the exact area scan is bounded, fails closed on a clip that throws, and a saved Exclude keeps applying

Row: T-08 Duplicate detection and exclusions. It stays PARTIAL; nothing here ticks it. Jev review is pending and nothing here claims approval. Synthetic fixture only (the 2026-10-22 T-08 sheet
`Synthetic-T08-Room.pdf`). Headless Chromium at desktop 1280x800 and tablet 834x1112. The corners of the two overlapping slabs in `carried` are real pointer presses; what no screen can make is made
another way and named below. No production, native or hardware claim.

Branch `feature/editor-t08-fixes` (clone `C:\repos\xray-engine-w-editor`), started from the integration tip 6bdf2f330 (the T-08 code of 821f410a, the T-05 code and the NUL fix are already in it). Code
commit 97c9fa3a0. Gates and every number are in `tests/gates.txt`. Source of the findings: `C:\repos\xray-coordination\review-2026-10-28\w-editor.md`, findings 3, 22, 23 and 25 (code) and 4, 5,
24, 26, 27 and 28 (the 2026-10-27 note, corrected in place: `proof/growth/2026-10-27-t08-exact-area-overlap/README.md`, section "Corrections").

## What was wrong (measured)

1. **The cost of the exact measure was not bounded** (findings 22 and 4). The scan limits (60 areas, 500 corners) bounded the work of the old 64 by 64 grid, not of a clip, whose cost follows the number of
   edge crossings. Two simple sawtooth outlines of up to 498 corners, one turned a quarter, so that every edge of one crosses every edge of the other (`tests/timing.mjs`, `tests/timing.json`):

   | corners each | edge pairs (the budget is 150,000) | one pair clipped | per edge pair |
   |---|---|---|---|
   | 20 | 400 | 7 ms | 16.65 us |
   | 50 | 2,500 | 24 ms | 9.54 us |
   | 100 | 10,000 | 85 ms | 8.5 us |
   | 200 | 40,000 | 323 ms | 8.07 us |
   | 300 | 90,000 | 578 ms | 6.42 us |
   | 387 | 149,769 | 1.0 s | 6.77 us |
   | 400 | 160,000 (over) | 1.2 s | 7.32 us |
   | 498 | 248,004 (over) | 2.2 s | 8.83 us |

   Four such 498-corner areas, all six pairs clipped, which is what the scan did before the budget: 1,488,024 edge pairs and 9.2 s.

   The note's "worst case the limits allow takes about 1.6 s" came from near-identical wobbly circles whose edges cross a handful of times (about 4 nanoseconds per edge pair, against 6 to 9 microseconds
   here, once the outlines have more than 50 corners). The scan runs synchronously on every job change, so one such pair froze the Takeoff screen for about two seconds per edit.
2. **The clip was outside the fail-closed path** (finding 25). Two thin triangles with near-coincident corners are valid areas (simple, positive net area, finite corners), and clipping them against each
   other makes polygon-clipping 0.15.7 raise "Unable to complete output ring ...". That exception left `computeTakeoffTotals`, so the Takeoff items totals would not render (the new test fails on the
   previous code with exactly that message). The input came from a deterministic search (`tests/clip-search.mjs`, 47 ms); whether a pair throws depends on the bit patterns of the coordinates, which is why
   `tests/clip-failures.mjs` lists each pair with the shifts it was checked at.
3. **The hold for an area that cannot be measured was never executed** (finding 3). No test reached it. Measured: no area the app measures reaches it. A deduction that cannot be clipped is refused
   earlier by the measurement itself ("Every boundary must be a positive, simple ring without crossings or repeated edges"), the area gets no quantity and is shown as not counted; 3,000,000 random
   triangle deductions inside a rectangle never made `prepareArea` throw. The branch is defence in depth against a record that disagrees with itself, and it is now executed by a test that feeds the scan
   exactly that, with a deliberate break that turns it red.
4. **A saved Exclude went inert** (finding 23). Under the 64 by 64 grid a pair at 49.98 percent was held, and an operator could choose Exclude on one slab. The exact measure does not detect that pair, and
   decisions applied only through detected pairs, so the saved choice matched nothing: two 100 m2 slabs at (0,0) and (2,49) went from 100 m2 to 200 m2 with the evidence CSV saying "No detected overlap", and
   nothing on screen said a decision had been lost or let the person reopen it.

## What changed

- `takeoffAreaOverlap.ts`: a prepared area carries `edges` (the corners of its outline and every deduction), and `needsClip(a, b)` says whether two areas have to be clipped at all (both have a net area and
  their bounding boxes overlap; a shared edge or corner alone does not). `coverShare` uses it and is otherwise unchanged.
- `takeoffItems.ts`, the area scan: a **calculation budget** of 150,000 edge pairs for one item and sheet, spent over the pairs that need a clip (the product of their corner counts). A pair that would
  take the group over it holds the whole group with the issue "The complete overlap scan exceeded its calculation budget. Areas in this item and sheet are held until the set or the outlines are
  reduced.", no pair is listed and no decision applies while it is held; this is how the line scan already treats its own budget. A clip that throws holds the **two areas of that pair** with their own
  issue ("The overlap of these two areas could not be measured, so they are held until an outline is corrected."), and the rest of the scan goes on.
- **A saved Exclude is carried**: a decision to exclude one of two areas binds to the exact source and to both outlines (it always did) and now stays in force while both are unchanged, also when the exact
  measure no longer detects the pair. The pair is listed with the share now measured ("now cover each other by 48.8% of the smaller one, which is less than half, so they are no longer held. You decided
  earlier that one of them is a duplicate, and that decision still applies.") and Reopen review works on it. "Both are distinct" changes no total and is not carried.
- `TakeoffItemsView.tsx`: that card text, and a React key for scan issues that includes their entities (two issues on one item and sheet shared a key).
- The evidence CSV names an area scan issue as an area scan: "Duplicate area scan incomplete", entity type "area", unit m2, "source-linked areas held" (it said "Line overlap scan incomplete", "run/sketch",
  m and "source-linked lines held").
- Tests: 12 new in `takeoffAreaDuplicates.test.ts` (19 before, 31 now), listed in `tests/gates.txt`.

## Evidence

| What | Where | Result |
|---|---|---|
| Unit tests | `src/studio/takeoffAreaDuplicates.test.ts` | 31 pass (19 before, 12 new) |
| Deliberate breaks | `tests/red-mutations.mjs` / `.json` | 23 of 23 turn at least one test red (8 are the original T-08 breaks with current target text, 15 are new); restored 31/31 |
| Browser journey, green | `browser/t08-fixes.mjs` / `t08-fixes.json` | 3 scenarios, 22 checks pass at each viewport, 0 browser errors, commit 97c9fa3a0, no uncommitted change in the source paths; 6 captures and 10 CSVs in the record with their sha256 |
| Red, previous `TakeoffItemsView.tsx` | `browser/t08-fixes.red-view.json` | `carried` and `clipfail` each fail at both viewports (4 of 4): the card text, and the console error from the shared React key |
| Red, previous `takeoffItems.ts` and `takeoffAreaOverlap.ts` | `browser/t08-fixes.red-scan.json` | `carried`, `budget` and `clipfail` each fail at both viewports (6 of 6): no card, no budget banner, and the Takeoff screen does not render for the thin triangles |
| Older journey, re-run on the fixed code | `proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs` / `.json` | 20 checks pass at each viewport, 0 browser errors, commit 97c9fa3a0 |
| Cost | `tests/timing.mjs` / `.json` | the table above |
| The inputs behind finding 25 | `tests/clip-search.mjs` (the deterministic search) and `tests/clip-failures.mjs` / `.json` | both pairs make the clip throw at the shifts the tests use |

The journey, scenario by scenario (each in its own browser context on the synthetic sheet with a locked scale and one area item "Slabs"; the last check of each is "no browser errors"):

- `carried` (11): two slabs drawn with real presses that share 48.9 percent of the smaller one (arithmetic on the stored corners; the grid held such a pair and the exact measure does not): no Overlaps to
  review section, both in the item total (summary CSV). The saved review is then written into the loaded job with the store's own setState, computed from the stored corners exactly as the scan
  computes a pair id and an outline fingerprint (the app only saves a review for a pair it holds, and it does not hold this one). The card appears with the share and the reason, the item row says one
  duplicate measurement was excluded, the summary CSV counts one slab with 1 excluded and 0 held, the evidence CSV says the named slab was excluded as a duplicate and the other was not, Reopen review
  removes the card and the saved decision, and both slabs count again.
- `budget` (6): four 498-corner sawtooth outlines are added to the loaded job and given to the item with the store's own actions (500 presses an outline is not a journey): the screen says "Totals held
  . complete scan needed ... exceeded its calculation budget", answers in well under the seconds one clip takes, the item row says 4 held and withholds the total, and the evidence CSV names the issue
  as an area scan.
- `clipfail` (5): two pairs of thin triangles whose clips throw, added the same way and kept clear of each other: the screen still renders, and shows one banner for each pair ("The overlap of these two
  areas could not be measured ..."), the item row says all four are held, and the console stays clean (two issues on one item and sheet used to share a React key).

### Captures, opened and what I saw (`runs/<viewport>/`; red runs keep `red-state-<scenario>.png` in `runs-red-<variant>/`)

- `01-carried-decision-listed.png`: the Overlaps to review card "Reviewed - duplicate excluded": "Slab 1 (25.07 m2) and Slab 2 (25.07 m2) now cover each other by 48.8% of the smaller one, which is less than half,
  so they are no longer held. You decided earlier that one of them is a duplicate, and that decision still applies.", two Open source region buttons, "Excluded Slab 2 from the total as a duplicate." and Reopen
  review; below it the Slabs row reads "Sheet 1: 25.07 m2" and "1 duplicate measurement excluded by operator review". The tablet shows the same with 13.62 m2, and the first measurement row under it reads "Overlap
  reviewed" (cut off at the right edge). Which slab is excluded depends on the ids the app gave them (the pair is ordered by id), so it differs between runs.
- `02-budget-held.png`: a red-bordered banner "Totals held - complete scan needed: Slabs - Sheet 1 - 4 areas. The complete overlap scan exceeded its calculation budget. Areas in this item and sheet are held until
  the set or the outlines are reduced."; the Slabs row "Nothing counted yet", "4 held pending overlap review; sheet quantities below are partial", 0.00 m2, "Partial - overlap review required", Withheld; the first
  measurement row "Slab 1 ... 81.25 m2 Held - overlap scan incomp(lete)" (cut off). The "Origin not recorded" chip is there because the outlines were added to the job, not drawn.
- `03-clip-failures-held.png`: two red-bordered banners, each "Slabs - Sheet 1 - 2 areas. The overlap of these two areas could not be measured, so they are held until an outline is corrected."; the Slabs row
  "Nothing counted yet", "4 held pending overlap review", Withheld; the first measurement row 0.00 m2, held.
- `runs/<viewport>/summary-before.csv`, `summary-carried.csv`, `summary-reopened.csv`, `evidence-carried.csv`, `evidence-budget.csv`: the CSVs the buttons produced, saved as plain ASCII, each with its size and
  sha256 in `browser/t08-fixes.json`. (The app writes CRLF line ends and the record's hash is of that text; git stores these files with LF, so a checked-out copy hashes differently. The same holds for the
  `summary.csv` files of the older journey.)
- At both sizes the lower part of the frame is blank: that is the app's layout at the moment of the capture (the card is at the foot of a short panel), not a cropped picture.

## Limits (what this does not show)

- The budget is on the product of corner counts, which is the most a clip can have to examine, not on the crossings it will really meet. It is conservative: ordinary outlines cost about a thousand times
  less per edge pair than the worst case. So a group is held when its corner products add up past 150,000 although it would have been measured in milliseconds. From `tests/timing.json`: groups of 12-corner outlines that all overlap each other use 112,320 edge pairs at 40 areas (780 pairs, measured in 43 ms) and are held at 50 (176,400 edge pairs, which would have taken 67 ms) and at 60 (254,880, 104 ms).
  A crossing-based budget would hold fewer groups; I did not build one. A held group is withheld from the total until the set or the outlines are reduced, as for the other scan limits.
- The worst case the budget lets through is one pair of about 387-corner outlines (149,769 edge pairs), 1.0 s on this machine.
- What no screen can make is made another way: the saved review of `carried` (written into the loaded job with the store's setState), the 498-corner outlines of `budget` and the thin triangles of `clipfail`
  (added to the loaded job and given to the item with the store's own actions). So the screens that show them are proved, and the way a person could arrive at them is not. The clip failures are real
  inputs that the app accepts as valid areas, found by a search; I know of no drawing on which a person produced one.
- The hold for an area that cannot be measured is executed only with a record that disagrees with itself (the measurements of a valid job and a job whose deduction was then broken); no area the app
  measures reaches it.
- Only a saved Exclude on a pair of areas is carried. A line or marker decision whose pair is no longer detected is not (their geometry and detection did not change here).
- The marker scan issue in the evidence CSV still says "source-linked lines held" in its status cell. That is older than this change and I left it.
- T-08 stays partial for the reasons the register gives: no cross-view reconciliation, no near-parallel line or repeated schedule-row detection, overlap judged only between areas of one item on one sheet,
  and areas that cover each other by less than half of the smaller one are not held, even if the person would call them duplicates.
- One synthetic sheet, two window sizes, headless Chromium. No paper print.

## Found outside my slice

- Verified register rows T-03, T-11 and T-13 name `src/studio/takeoffItems.ts` as code, and this branch changes that file again. At this tip the register-wide check (`node scripts/proof-expiry.mjs --register`) reports: T-03 expired changed since 6837d02e: src/studio/SourceAreaEditor.tsx, src/studio/TakeoffItemsView.tsx, src/studio/takeoffItems.ts; T-11 expired changed since d1727422: src/studio/TakeoffItemsView.tsx, src/studio/domain.ts, src/studio/store.ts, src/studio/takeoffItems.ts; T-13 no -pin    the row names no code commit: nothing can expire it. (That tool reads "Code commits" in the plural since 289a807e.)
- `takeoffEvidenceCsv` labels a **marker** scan issue "source-linked lines held" (older than this change).

## Proposed register wording (T-08, replaces the one in the 2026-10-27 note; not applied; the row stays partial)

State: partial (T-08 exact area overlap, 2026-10-27, review fixes 2026-10-28; Jev review pending). The overlap of two area measurements is measured exactly: each area is its outline with its deduction holes
cut out, the two regions are clipped against each other, and two areas on the same sheet and takeoff item are held for review when they share at least half of the smaller net area (within 1e-9); areas that
cover each other by less than half of the smaller one are not held, even if the person would call them duplicates. The measure is bounded by a calculation budget (150,000 edge pairs for one item and sheet, the
product of the corner counts added up over the pairs that need a clip): past it the whole group is held with the reason on screen; a pair whose clip cannot be resolved (two thin triangles with near-coincident
corners do it) is held as a pair and the rest of the scan goes on; a decision to exclude one of two areas keeps applying while both outlines are unchanged, also when the exact measure no longer holds the pair (the
pair is listed with the share now measured and can be reopened). A deduction counts toward the 500-corner limit, and an area that cannot be measured has no quantity and is not counted. Evidence: 31 unit tests
(12 added by the review fixes), 23 deliberate breaks each turn a test red; headless Chromium at both viewports: the exact-overlap journey with real pointer events (20 checks each, re-run on the fixed code)
and the review-fix journey (22 checks each, three scenarios) pass, and with the previous files put back every scenario that covers a fix fails. Code commits 821f410a and 97c9fa3a0 (replace with the merge commit).
Code: `src/studio/takeoffAreaOverlap.ts`, `takeoffItems.ts`, `TakeoffItemsView.tsx`. Proof: `proof/growth/2026-10-27-t08-exact-area-overlap/README.md` and `proof/growth/2026-10-28-t08-fixes/README.md`.
Remaining: Partial: cross-view reconciliation (a quantity measured on a plan and again from a section or elevation) and broader duplicate patterns such as near-parallel lines or repeated schedule rows are still not
detected; areas are compared only within one takeoff item and sheet; areas covering each other by less than half of the smaller one are not held, even if the person would call them duplicates; the scan limits are 60
areas and 500 corners an area, and a group whose corner products add up past the calculation budget is held rather than measured (for example 50 areas of 12 corners that all overlap each other), which is conservative; the
screens for the budget hold, the clip failure and a carried decision were proved with outlines and a saved review put into the loaded job, not made by a person; nothing was printed or priced from this; no production,
native or hardware claim.

## Reproduce

From the clone, with its dev server on 8127 (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8127`):

    node --experimental-strip-types --test src/studio/takeoffAreaDuplicates.test.ts
    node proof/growth/2026-10-28-t08-fixes/browser/t08-fixes.mjs http://127.0.0.1:8127/
    node proof/growth/2026-10-28-t08-fixes/tests/red-mutations.mjs
    node proof/growth/2026-10-28-t08-fixes/tests/timing.mjs
    node proof/growth/2026-10-28-t08-fixes/tests/clip-failures.mjs
    node proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs http://127.0.0.1:8127/

The two red browser runs are `--expect-red=view` (the previous `TakeoffItemsView.tsx`) and `--expect-red=scan` (the previous `takeoffItems.ts` and `takeoffAreaOverlap.ts`), with the previous files put back
(`git show 6bdf2f330:<path>`) and the committed ones restored afterwards (`git show HEAD:<path>`); `git status` under `src` was empty after each. `--scenario=<name>` and `--only=<viewport>` run part of the journey
while developing; the committed evidence is always a full run.
