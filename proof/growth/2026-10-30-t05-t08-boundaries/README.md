# T-05 and T-08 remaining boundaries (w-field, 2026-10-30)

The chief asked for the remaining boundaries of T-05 and T-08, if they are small. Branch `feature/takeoff-t05-t08-boundaries`,
from integration `2460ee85` (wave 15), merged with integration `e5f51062` (wave 16) at `1cfd2681`. Every final run and gate below is
on `1cfd2681`. Both rows are partial; the register status is the chief's call, and nothing here claims verified. Jev review is
pending.

Quoted screen text writes the app's degree sign as <deg> and its superscript two as <sup2>, so this file stays ASCII.

Summary:
- T-05: two boundaries closed in code.
  - The basis of each area is printed on screen, beside its quantity, in the Takeoff items measurement list. The item row says
    what its counted areas rest on.
  - An item that adds plan areas and sloped roof surfaces is flagged.
  - A third boundary, the sample or ambiguous drawing in a browser, cannot be reached by a person; see below.
- T-08: no change. None of its remaining boundaries is small, and two of them cannot be reached by a person at all. Reasons and
  one question for the chief are below.

## T-05: the basis on screen, and an item that mixes bases

Before: the evidence CSV and the area editor said what an area's quantity rests on. The Takeoff items row and the measurement list
did not, and an item adding a room's plan area to a roof's sloped surface was not flagged.

### What changed

Code commits `09cf7f18`, `af0d05d0`, `88cea253`.
- `src/studio/takeoffAreaBasis.ts` (new): `itemAreaBases(totals, measurements)` gives, for each area item, the number and sum of its
  counted plan areas and sloped roof surfaces, and whether it adds both.
  - An area counts as the item's total does: it has a quantity, and no overlap review holds or excludes it.
  - An area whose basis is not established has no quantity, so it is never counted here.
- `src/studio/TakeoffItemsView.tsx`:
  - In the measurement list, under each area's quantity: "Plan area"; "Sloped roof surface at 22.5<deg> pitch"; or, in the warning
    colour, "Roof surface not established: the plan area is not the quantity" (a roof plane without pitch evidence) or "Basis not
    established" (an area that could not be measured).
  - In the item row, under the sheet quantities: "Basis: plan area" or "Basis: sloped roof surface".
  - For an item that adds both, in the warning colour: "Adds 1 plan area (25.07 m<sup2>) and 1 sloped roof surface (21.10 m<sup2>). A plan
    area and a sloped roof surface are different measures: check that this item should add them." The figures follow the chosen
    units.
- `src/studio/TakeoffItemsPanel.tsx`: computes the bases from the same totals and passes them in.
- `src/studio/takeoffAreaBasis.css` (new, imported by the panel): the basis line wraps under the quantity in the body font. The
  quantity column is 100 px wide and keeps its figures on one line, so without this the line ran under the item column. A basis that
  is not established shows in the warning colour; the table's small text is otherwise muted.
- `src/studio/TakeoffItemsView.test.ts`: the new tests. They live in this suite, so no new suite is added to the shared manifest.

### Tests, red first, breaks

New tests in `TakeoffItemsView.test.ts`:
- the measurement list prints each of the four basis lines under its quantity;
- the item row states plan or sloped, and flags a mixed item with both counts and sums;
- for `itemAreaBases`:
  - plan only and sloped only;
  - mixed;
  - not counted: no quantity, not established, unassigned, an unknown item, or not an area;
  - held by an undecided pair, excluded as a duplicate, kept when reviewed as distinct, and all held by an incomplete scan.

Red on the `2460ee85` view (`unit/red-view-on-2460ee85.txt`): both view tests fail. Five deliberate breaks each turn a test red
(`unit/break-*.txt`):
- A: held areas counted;
- B: never mixed;
- C: no basis under a plan area;
- D: a mixed item not flagged;
- E: the pitch dropped.

Green: `unit/green.txt`, 30 of 30.

### Browser (`browser/t05-basis-on-screen.mjs`)

Built from the T-05 CSV journey (`proof/growth/2026-10-27-t05-area-basis-csv`): the same synthetic sheet, scale bar and three areas.
Every corner is a real pointer press, and every select choice is real. Headless Chromium at desktop 1280x800 and tablet 834x1112,
a fresh context each. The expected figures are computed from the stored corners (shoelace, and plan area over cos 22.5 deg), never
read from the app.
1. A room, a roof plane with pitch evidence (22.5 deg) and a roof plane without are drawn. Two items are made: Floors and Roofing.
2. Room goes to Floors; both roof planes go to Roofing.
3. The measurement list shows "Plan area" under the room's quantity, "Sloped roof surface at 22.5<deg> pitch" under the pitched roof's,
   and "not counted" with the warning line under the unpitched roof.
   - The line stays inside its 100 px cell.
   - The warning is in the warning colour.
4. The item rows read "Basis: plan area" (Floors) and "Basis: sloped roof surface" (Roofing, with 1 not counted yet).
5. Room is moved to Roofing. Roofing is flagged "Adds 1 plan area (...) and 1 sloped roof surface (...) ...", the two figures equal
   to the stored-corner arithmetic to the cent. Floors states no basis.
6. After a reload, the same.

Green on `1cfd2681` (`browser/t05-basis-on-screen.json`, log `browser/green.log`, captures under `runs/`): **PASS**, 15 of 15
checks at each size, 4 captures each, 0 browser errors, the source tree clean. At desktop the room's plan area is 25.07 m2 and the
roof's sloped surface 21.10 m2. At tablet the same taps on a larger image give 13.62 m2 and 11.46 m2. Each equals its stored-corner
arithmetic to the cent.

Expected red (`browser/t05-basis-on-screen.red.json`, `runs-red/`): with `TakeoffItemsView.tsx` and `TakeoffItemsPanel.tsx` as
integration has them, it fails at both sizes at "the room's row says plan area under its quantity".

Captures read:
- desktop: 01 the measurement list, with the three basis lines and names visible; 03 the Roofing flag;
- tablet: 01 the measurement list; 02 the item rows ("Basis: plan area", "Basis: sloped roof surface", 1 not counted yet); 04 after
  a reload;
- the red state at desktop: no basis lines.

### Look-only multi-view audit (Daniel's global rule)

`--audit` runs the journey at desktop size, then the `multi-view-audit` skill's `inject.js`. Captures are in `runs-audit/`; record
in `browser/t05-basis-on-screen.audit.json`.
- The device frame loads the same page. The app holds one window per project (a Web Lock), so the frame shows "Project is
  currently open in another window (Read-Only Mode)" (`00-frame-shows-the-one-window-lock.png`).
  - Its "Take Over Session" writes, so it was not pressed.
- The desktop page then leaves, which frees the lock. The same project opens at phone width (390x844) and at the skill's tablet
  size (820x1180), in pages of the same browser profile. The only input is opening Takeoff and scrolling.
- At both sizes:
  - the Roofing flag reads in full inside the page (no page overflow);
  - the sloped roof basis line lies inside its quantity cell.

  Phone captures read: `phone-item-row.png` (the flag wraps in the item column of the sideways-scrolling table) and
  `phone-measurement-list.png` (the basis lines wrap under the quantities). Tablet: `tablet-item-row.png`.
- These audit captures are not proof captures; the proof stays at desktop 1280x800 and tablet 834x1112.

### Not done for T-05, and why

- The sample or ambiguous drawing in a browser. On a fresh project the plan is the sample "No source plan". Run and Area are not
  offered until a scale is locked on an imported drawing (probe, desktop: "Set the scale to start measuring", no Area button). So a
  person cannot put an area on a sample drawing.
  - The only routes are a crafted project file or a backup. A backup is digest-verified, so it would have to be built by hand.
  - That state stays proved in unit tests (as it was).
- The canvas markup list under the plan (in `Studio.tsx`) still shows an area's quantity and perimeter without its basis. Changing
  `Studio.tsx` would expire T-01, T-09 and D-02 again. The area editor and the Takeoff items list say it.
- Volumes, elevations, slabs and walls, `quantity.ts` and the architect's roof line are unchanged (as the row says).

## T-08: no change, and why

The remaining boundaries, one by one:
- **Cross-view reconciliation, near-parallel lines, repeated schedule rows, comparison across items.** These are new detectors.
  Across items needs a rule for areas that may overlap by design (a floor and a ceiling). None is small.
- **Less than half not held; the scan limits.** These are design choices, stated as such.
- **The budget-hold screen made by a person.**
  - Only bounding boxes matter for the budget: a pair counts when its boxes overlap. So nested outlines would do, and no corner
    needs to cross another outline.
  - But the sum of corner products must exceed 150,000, which takes about 600 presses or more: four 160-corner outlines, or six of
    100.
  - A press within 12 px of an existing corner or edge selects it instead, so the outlines need a zoomed plan.
  - That is a long, fragile journey for a screen no estimator reaches by hand; I did not build it.
- **The clip-failure screen made by a person.** It needs corners at particular bit patterns, 1e-9 to 1e-5 of a page unit apart
  (`proof/growth/2026-10-28-t08-fixes/tests/clip-failures.mjs`). A pointer press maps screen pixels to page units through the view's
  transform, so a person cannot place them.
- **A carried decision made by a person.** A saved Exclude binds to both outlines, holes included in the fingerprint
  (`takeoffItems.ts`, `sha256Hex([points, holes])`). The exact measure is a function of exactly that geometry, so while both
  fingerprints match, the share is the share the decision was made on.
  - The carried case arises only for a decision saved under the earlier estimate (the 64 by 64 grid), that is, from older project
    data.
  - Adding a deduction changes the fingerprint, so the decision does not carry. A person cannot make this state in the current app.
- **"Nothing was printed or priced from this"**: a question for the chief, not a change.
  - Pricing offers a takeoff item's quantity (`src/studio/pricing/takeoffQuantities.ts`, `offerFor`). For an item with areas held
    for overlap review, it offers the partial total, with the note "N measurements are held for overlap review".
  - The Takeoff items row shows that total as "Partial" and the quantity with waste as "Withheld".
  - Should a held item be refused for pricing until the review is done? That would turn a linked line "missing" and refuse a quote,
    which already happens for a missing item.
  - No ticked row lists `takeoffQuantities.ts`, but the panel's wording would change. I did not change it without your say.

## Re-runs of the rows this branch expires

`node scripts/proof-expiry.mjs --register` on the tip lists 5 ticked rows as expired, all for `TakeoffItemsView.tsx`,
`TakeoffItemsPanel.tsx` or `TakeoffItemsView.test.ts`: T-03, T-06, T-10, T-11 and T-13. Each was re-run on `1cfd2681` with the harness of the
package that pinned it at `1f08d79a`, copied unchanged into `proof/growth/2026-10-30-t05-reprove-<row>/`.

All **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, the source tree clean.

| Row | Harness | Result on `1cfd2681` |
|---|---|---|
| T-03 | `t03-sheet-set-totals.mjs` | PASS, 4 checks each size; figures equal the earlier package's exactly. Capture 04 shows "Basis: plan area" under Floor slab |
| T-06 | `t06-trade-packages.mjs` | PASS, 23 of 23 steps each size, step for step the same as at `1f08d79a` |
| T-10 | `live-navigation-check.mjs` | PASS at both sizes; only the previews' vertical positions differ (up to 26 px), and the in-preview check passed |
| T-11 | `t11-stock-lengths-packs.mjs` | PASS, 4 checks each size; figures the same |
| T-13 | `live-download-and-reopen.mjs` | PASS at both sizes; the CSV reports the same |

Each package's README has the captures opened and the proposed re-pin text "Code commit `1cfd2681`".

T-03's harness presses straight after moving the pointer. With another chat running browser journeys on the machine, some presses
landed before the point snap caught up, by a fraction of a pixel and within its tolerance. I ran it five times with this change and
five times without, the last six interleaved. Off-snap presses appeared in both (`proof/growth/2026-10-30-t05-reprove-T-03/attempts/ab-rounds.txt`).
The recorded run snapped every corner.

## Gates on `1cfd2681` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5496 tests, 5495 pass, 0 fail, 1 skipped, in 14 batches. The new tests are in
  `src/studio/TakeoffItemsView.test.ts`, which is already in the manifest; there is no new suite.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites (assessment, audit-crosswalk, audit-reference-lock, evidence-paths, industry-work coordination): 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 18 of 18 verified rows current. Of the 50 ticked rows outside the pricing package, the
  5 expired are the 5 re-run above.

## Proposed register wording (for the chief)

T-05, appended to the row (it stays partial):

> The Takeoff items measurement list prints each area's basis under its quantity: "Plan area", "Sloped roof surface at 22.5 deg
> pitch", or in the warning colour "Roof surface not established: the plan area is not the quantity" or "Basis not established". An
> area item's row says "Basis: plan area" or "Basis: sloped roof surface", and an item that adds plan areas and sloped roof surfaces
> is flagged with both counts and sums ("... are different measures: check that this item should add them"). Proved at desktop
> 1280x800 and tablet 834x1112 with real pointer presses and select choices in headless Chromium (15 checks each, 0 browser errors,
> figures from the stored corners to the cent, red with the previous view and panel), 5 deliberate breaks; a look-only multi-view
> audit at phone and tablet width. Code commits `09cf7f18`, `af0d05d0`, `88cea253`. Code: `src/studio/takeoffAreaBasis.ts`;
> `src/studio/TakeoffItemsView.tsx`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/takeoffAreaBasis.css`;
> `src/studio/TakeoffItemsView.test.ts`. Proof: `proof/growth/2026-10-30-t05-t08-boundaries/README.md`.

In T-05's Remaining:
- delete "the on-screen Takeoff items row and measurement lists do not print the basis next to a counted area (the area editor
  does); an item that mixes plan areas and sloped surfaces is not flagged";
- add "the canvas markup list under the plan still shows an area without its basis";
- after "proved in unit tests, not in a browser", add "(a person cannot put an area on a sample drawing: measuring needs a scale
  locked on an imported drawing)".

T-08, no state change. In its Remaining, the sentence on screens "not made by a person" could say why:
- the carried decision arises only from a decision saved under the earlier grid estimate;
- the clip failure needs corners at particular bit patterns;
- the budget hold needs about 600 presses on nested outlines.

## Limits

- Headless Chromium on a development server. No production, native or hardware claim.
- No standard is encoded and no qualified review has been done. Jev review pending.
