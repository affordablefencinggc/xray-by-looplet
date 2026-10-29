# T-05: the markup list beside the plan prints each area's basis (w-field, 2026-10-30)

T-05 "Volumes, slopes and elevations" is partial. Its Remaining named "the canvas markup list under the plan still shows an area
without its basis". The Takeoff items list prints it, since `fadd734f`. The chief asked for the same line there, with the logic in
`takeoffAreaBasis.ts` and the `Studio.tsx` change kept to a call.

Branch `feature/takeoff-t05-markup-basis`, from integration `5960e7eb` (wave 20). Code commit `0aa01401`. Every run and gate below is
on `0aa01401`, with the source tree clean. The register status is the chief's call; nothing here claims verified. Jev review is
pending.

## The change

- `src/studio/takeoffAreaBasis.ts`:
  - `areaBasisLine(basis)` gives the line under an area's quantity, with the same words as the Takeoff items list: "Plan area";
    "Sloped roof surface at 22.5 deg pitch"; or, as a warning, "Roof surface not established: the plan area is not the quantity" or
    "Basis not established".
  - `MarkupAreaBasis({ markupId, measurements })` prints it as a `small` under a markup that is an area with a basis, and nothing
    otherwise. It uses `createElement`, so the module stays importable by node tests.
- `src/studio/Studio.tsx`: one import, and one element in the markup list row, under the label and perimeter:
  `<MarkupAreaBasis markupId={m.id} measurements={takeoffMeasurements} />`. `takeoffMeasurements` was already computed there.
- `src/studio/takeoffAreaBasis.css`: the line sits on its own line in the row, with the warning colour when not established.

The words exist twice, in `TakeoffItemsView.tsx` (AreaBasisNote) and here; that file was left alone so T-03, T-10, T-11 and T-13 do
not expire again. A test reads `TakeoffItemsView.tsx` and fails if its words differ from these.

## Tests, red first, breaks

New suite `src/studio/takeoffAreaBasis.test.ts`. **It is not in `scripts/src-test-files.json`**: I added the line locally for the
gate run and did not commit it. Please add it at merge. It has three tests:
- the five lines, including a pitch to two decimals and a sloped surface without a pitch;
- the same words as the Takeoff items list, read from `TakeoffItemsView.tsx`;
- `MarkupAreaBasis` renders the plan and warning lines with their classes, and nothing for an area without a basis, a run, or a
  markup with no measurement.

Red on `5960e7eb` (`unit/red-on-5960e7eb.txt`): the exports do not exist. Breaks (`unit/break-*.txt`), each red:
- A: the plan area says nothing;
- B: any area's basis for any markup;
- C: the warning not marked.

Green: `unit/green.txt`, 3 of 3. `TakeoffItemsView.test.ts` unchanged: 30 of 30.

## Browser (`browser/t05-markup-basis.mjs`)

Built from `proof/growth/2026-10-30-t05-t08-boundaries/browser/t05-basis-on-screen.mjs`, with the same synthetic sheet, scale bar and
three areas. Every corner is a real pointer press. Headless Chromium at desktop 1280x800 and tablet 834x1112.
- The markup list rows read: Room "Plan area", Roof 22.5 "Sloped roof surface at 22.5 deg pitch", Roof no pitch "Roof surface not
  established: the plan area is not the quantity".
- Each is the same as the Takeoff items measurement list's line for the same area.
- The warning is in the warning colour, and every row holds its line inside it.
- After a reload, the same.

Green (`browser/t05-markup-basis.json`, log `browser/green.log`, captures under `runs/`): **PASS**, 14 of 14 checks at each size,
0 browser errors.

Expected red (`browser/t05-markup-basis.red.json`, `runs-red/`): with `Studio.tsx` as integration `5960e7eb` has it, it fails at both
sizes at "the markup row for Room prints its basis line under the label".

Captures read:
- desktop 01: the three rows, "Room - sheet 1 - perimeter 22.17 m" with "Plan area" under it, Roof 22.5 with "Sloped roof surface at
  22.5 deg pitch", and Roof no pitch with the warning line in the warning colour;
- tablet 02: the same after a reload;
- the red state.

## Rows this expires, re-run

`node scripts/proof-expiry.mjs --register` on `0aa01401` lists 3 ticked rows as expired, all for `Studio.tsx`: T-01, T-09 and D-02.
`DocumentPreview.tsx` and `store.ts` did not change, so D-01 is not among them.

Each was re-run on `0aa01401` with the harness of the package that pinned it at `1f08d79a` (`proof/growth/2026-10-30-t02-t06-reprove-<row>`,
whose T-01 harness is the ruffles-p20 one), copied unchanged into `proof/growth/2026-10-30-t05m-reprove-<row>/`. All **PASS** at
desktop 1280x800 and tablet 834x1112 at the first attempt, 0 browser errors.

Compared with the `1f08d79a` evidence after removing ids, hashes, times, paths and the port, every check and figure is the same.

Each package's README has the captures opened and the re-pin text "Code commit `0aa01401`".

## Gates on `0aa01401` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5505 tests, 5504 pass, 0 fail, 1 skipped. Run with the new suite's manifest line added locally; the
  3 new tests ran.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `proof-expiry`: exit 0. 18 of 18 verified rows current; the 3 expired ticked rows are the 3 re-run above.

## Proposed register wording (for the chief)

In T-05's Remaining, delete "the canvas markup list under the plan still shows an area without its basis", and add: "The markup list
beside the plan prints the same basis line under each area (2026-10-30; code commit `0aa01401`; proof
`proof/growth/2026-10-30-t05-markup-basis/README.md`)." T-05 stays partial for its other named items: volumes, elevations, slabs and
walls, `quantity.ts`, and the sample-drawing case in a browser.

## Limits

- The two lists share the words by a test, not by one component: `TakeoffItemsView.tsx` keeps its own `AreaBasisNote` so no ticked
  row that lists it expires.
- Headless Chromium on a development server. No production, native or hardware claim. Jev review pending.
