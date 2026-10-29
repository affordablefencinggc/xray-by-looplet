# T-06 Trade and work-package classification (w-field, 2026-10-29)

Register row: **T-06 Trade and work-package classification** - Reclassification updates totals without duplicate
measurements.

Before: gap (assessed 2026-09-10). The 2026-10-28 review (`proof/growth/2026-10-28-c-t-review/REVIEW.md`, the T-06 row)
found the following:
- Trade exists on runs, in engine quantities and as a job trade list.
- It is not on a `TakeoffItem`.
- Totals are per item and per sheet only.

The review asked for three things:
- a user-definable hierarchy (trade, work package, cost code);
- every item bound to a node;
- reclassification that moves quantity between totals without creating or deleting a measurement.

The cost code part is T-15, which is already delivered: items are classified against the project's Quantity
classification worksheet. This package adds the other two axes, trade and work package. It is not a second copy of the
T-15 hierarchy.

## Branch and commits

`feature/takeoff-t06-trade`, branched from integration `07a71cc8` (wave 10).

- `3d6035e1`: the feature and its tests.
- `7ca1f639`: the fields are given a visible field style (a fault seen in the first captures), and the totals rows line
  up.

## What changed

- `src/studio/takeoffTrades.ts` (new): the rules.
  - **Names.** `readGroupName` trims a name, collapses its inner spaces and treats a blank as none. It refuses control
    characters and names over 120 characters.
  - **One spelling per group.** `groupValue` makes a name typed in another case join the group already in use, so one
    group never splits into two spellings. Renaming a whole group may change its case.
  - **Reclassifying.** `reclassifyItems` sets or clears the trade or work package of the chosen items, all or nothing.
    It leaves every other field as it was.
  - **Totals.** `groupBreakdown` builds the totals by trade or by work package from the item totals, so overlap holds and
    exclusions are already applied. It works unit by unit and puts items with none in their own row. Each time it is
    built it checks that every item is in exactly one row and that the rows add up to the item totals and their counted
    measurements.
  - **Preview.** `previewReclassify` shows each item, each total before and after, and the whole. Neither the whole nor
    the number of counted measurements changes.
- `src/studio/domain.ts`: `TakeoffItem` gains optional `trade` and `workPackage` fields (trimmed, 1 to 120 characters).
  Older items without them still load, and an empty name is never stored.
- `src/studio/store.ts`: `reclassifyTakeoffItems(itemIds, { field, to })` is one undo step in the studio's one history
  (the T-14 takeoff snapshot). It does not touch assignments or measurements, and a refused change changes nothing.
- `src/studio/TakeoffItemsView.tsx` and `TakeoffItemsPanel.tsx`:
  - **Item rows.** Each item row has a Trade field and a Work package field. They are typed, or picked from the names in
    use (a datalist).
  - **Chosen items.** "Change their [Trade | Work package] to ..." gives a preview before anything changes, using the
    T-14 affected-items preview. The preview lists:
    - each item before and after;
    - each total before and after;
    - "All work packages together: 9.00 m -> 9.00 m";
    - "Measurements counted: 2 -> 2. Moving items adds no measurement and removes none."
  - **Trades and work packages section.** It holds a "By trade" table and a "By work package" table. The columns are
    name, items, measurements counted and quantity, and an "All trades" row is the sum.
    - Each name is a rename field: renaming moves all of that group's items in one step. Renaming a group into another
      name merges the two.
    - Under each table is a check line: "Check: the trade rows add up to the item totals (9.00 m), and each of the 2
      counted measurements is in one row only." If the rows ever do not add up, an alert says so.
  - The quantities follow the metric or imperial choice (U-11).
- `src/studio/takeoffItems.ts`: both CSV exports gain `Trade` and `WorkPackage` columns, but only once an item has
  either. Earlier exports keep their exact columns.
- `src/studio/takeoffClassification.css`: field and table styles.
- Tests, all in existing suites (no new suite, no manifest change):
  - `src/studio/takeoffBulk.test.ts`: 11 new tests.
    - The pure rules: names, spelling, totals, all-or-nothing, preview.
    - The store: one step, undo and redo, rename and merge, a refused change.
    - A seeded sequence of 160 random reclassifications, assignments, undos and redos. After every step, each counted
      measurement is in exactly one trade row and one work package row, and the rows add up to the measurements.
    - Old items load, and the CSV columns appear only when used.
  - `src/studio/TakeoffItemsView.test.ts`: 2 new render tests.

## Tests first and red

- Written before the code: `unit/takeoffBulk-red-before-fix.txt` (the suite fails: `takeoffTrades.ts` did not exist) and
  `unit/TakeoffItemsView-red-before-fix.txt` (the T-06 render test fails against the previous view).
- Deliberate breaks, each restored afterwards:
  - `unit/break1-double-count.txt`: a moved item also stays counted in the none row. 4 tests fail, including the random
    sequence.
  - `unit/break2-other-field-dropped.txt`: setting a trade drops the work package. 3 tests fail.
  - `unit/break3-no-undo-step.txt`: the move is not an undo step. The one-step test fails.
- Green: `unit/takeoffBulk-green.txt` (19 of 19) and `unit/TakeoffItemsView-green.txt` (24 of 24).

## Browser journey (`browser/t06-trade-packages.mjs`)

Headless Chromium at desktop 1280x800 and tablet 834x1112, each in a fresh context. Input is real clicks, typing and key
presses. The dev server is 127.0.0.1:8137 from this clone at `7ca1f639` (`source.changes` empty).

Setup (not the behaviour under test): the synthetic SC10 job is seeded, as the T-14 proof does. It holds a calibrated 5 m
run "Measured wall A" and a 4 m run "Measured wall B".

1. Two items are added, External wall and Partition, and each run is assigned to one.
2. A trade and a work package are typed in each row. Partition's trade is typed as "carpentry " and joins "Carpentry":
   one row of 9.00 m, 2 measurements, check balanced.
3. Partition's trade is typed as Plasterboard. The rows become Carpentry 5.00 m (1) and Plasterboard 4.00 m (1), with all
   trades 9.00 m (2). The assignments are unchanged.
4. Both items are chosen, and their work package is changed to "WP-3 Walls" after a preview:
   - "External wall (5.00 m): WP-1 Envelope -> WP-3 Walls" and "Partition (4.00 m): WP-2 Fit-out -> WP-3 Walls";
   - "WP-1 Envelope: 5.00 m -> nothing", "WP-2 Fit-out: 4.00 m -> nothing", "WP-3 Walls: nothing -> 9.00 m";
   - "All work packages together: 9.00 m -> 9.00 m";
   - "Measurements counted: 2 -> 2. ...".

   Previewing changes nothing. Apply is one step: WP-3 Walls holds 9.00 m with 2 measurements, and the takeoff offers
   'Undo last takeoff change' for 'Moved 2 takeoff items to work package "WP-3 Walls".'
5. "Undo last takeoff change" puts both back (WP-1 Envelope 5.00 m, WP-2 Fit-out 4.00 m). Ctrl+Y applies the move again.
6. The trade Plasterboard is renamed "carpentry". It merges into Carpentry: one row of 9.00 m with 2 measurements, nothing
   counted twice. Ctrl+Z splits the rows again.
7. Measured wall B is moved to External wall in its measurement row. Carpentry becomes 9.00 m with 2 measurements and
   Plasterboard 0.00 m with 0. All trades stay 9.00 m and 2.
8. Both CSV downloads end with Trade and WorkPackage:
   - In the summary CSV, the item totals by trade are Carpentry 9 and Plasterboard 0.
   - In the evidence CSV, both measurement rows read Carpentry, WP-3 Walls.
   - The files are 994 and 2,751 bytes, byte-identical at both sizes.
9. After a reload everything is kept.

After every step, the job's runs (fingerprint) and the list of measurements on the drawing are compared with those at
the start. They are equal at every step: no reclassification adds, removes or changes a measurement.

Result `browser/t06.json`: **PASS**, 23 checks at each size, 18 captures, 0 browser errors.

### Expected red

Two runs at `7ca1f639`, each with one line changed and restored afterwards (`git status` clean under `src/` after each):

- `browser/t06-red-double-count.json` (captures under `runs-red-double-count/`): a moved item is also counted in the none
  row. It FAILS at step 2 at both sizes: the page shows a "No trade" row of 9.00 m, "All trades 18.00 m, 4", and the
  alert "The trade rows (18.00 m, 4 measurements) do not add up to the item totals (9.00 m, 2 measurements)". This is
  what the check line exists to catch.
- `browser/t06-red-no-undo-step.json`: the move is not recorded as an undo step. It FAILS at step 4 at both sizes: the
  last undoable change still reads "Assigned a run to a takeoff item", so Undo would undo the wrong thing.

### Captures (all read)

At each size, under `runs/<size>/`:
- `01-trade-and-package-typed.png`: the totals section, with one Carpentry row of 9.00 m and the work package rows.
- `01a-item-rows.png`: the item rows with their Trade and Work package fields. On the tablet, the External wall name sits
  under the tool bar, but its two fields show.
- `02-one-item-moved.png`: Carpentry 5.00 m and Plasterboard 4.00 m.
- `03-move-preview.png`: the preview, with the items, the package totals, the whole and the measurement count.
- `04-moved-to-one-package.png`: WP-3 Walls holds 9.00 m.
- `05-after-undo.png`: the two packages back.
- `06-rename-merges.png`: Carpentry holds 9.00 m.
- `07-measurement-moved.png`: Carpentry 9.00 m (2) and Plasterboard 0.00 m (0).
- `08-after-reload.png`: kept after the reload.

The expected-red `99-state-at-the-failing-check.png` was read too: the unbalanced alert under the trade table.

## Gates on `7ca1f639` (`gates/`)

- `node scripts/run-src-tests.mjs`: 5342 tests, 5341 pass, 0 fail, 1 skipped.
- `npx tsc --noEmit`: exit 0. `npm run build`: exit 0.
- Planning suites: 34 pass, 0 fail.
- `node scripts/proof-expiry.mjs --register`: 15 of 15 verified rows current. 9 ticked rows are expired by this branch's
  files: T-01, T-03, T-04, T-09, T-10, T-11, T-13, D-01 and D-09 (`store.ts`, `domain.ts`, `takeoffItems.ts`,
  `TakeoffItemsView.tsx`, `TakeoffItemsPanel.tsx`, `TakeoffItemsView.test.ts`). Each was re-run on this tip; see
  "Re-runs".

## Re-runs of the rows this branch expires

Each of the 9 rows was re-run with its wave 9 harness, copied unchanged into `proof/growth/2026-10-29-t06-reprove-<row>/`,
against `7ca1f639`. Each run had the source tree clean, and each result is PASS at both sizes with 0 browser errors in
the recorded run. Every figure and check equals the wave 9 evidence. The only differences are:
- random record ids, the server port and the commit;
- for T-10 only, the preview's vertical position on the tablet, by up to 31 px, because the takeoff panel is taller with
  the T-06 fields. The check that the focused region is inside the preview passed.

T-09 tablet needed three attempts. Attempts 1 and 2 passed every check they reached and failed only on the intermittent
"Failed to load resource: net::ERR_FILE_NOT_FOUND" message that the wave 9 package already documents: a revoked blob:
URL that predates this branch. Both attempts are kept under `attempts/`.

Two captures were opened per row; T-13 takes none. Each package's README carries the proposed re-pin text, with code
commit `7ca1f639`:
- T-01: `proof/growth/2026-10-29-t06-reprove-T-01/README.md`
- T-03: `proof/growth/2026-10-29-t06-reprove-T-03/README.md`
- T-04: `proof/growth/2026-10-29-t06-reprove-T-04/README.md`
- T-09: `proof/growth/2026-10-29-t06-reprove-T-09/README.md`
- T-10: `proof/growth/2026-10-29-t06-reprove-T-10/README.md`
- T-11: `proof/growth/2026-10-29-t06-reprove-T-11/README.md`
- T-13: `proof/growth/2026-10-29-t06-reprove-T-13/README.md`
- D-01: `proof/growth/2026-10-29-t06-reprove-D-01/README.md`
- D-09: `proof/growth/2026-10-29-t06-reprove-D-09/README.md`

## Limits (stated, not hidden)

- Trade and work package are names the estimator types, one of each per item. There is no list managed separately.
  Names are joined case-insensitively, but a misspelling ("Carpentery") is a separate group until it is renamed into the
  right one. Renaming merges them and is shown in the browser run.
- No standard classification (NRM, Uniclass, CSI) is encoded. A person may type such codes; the cost-code hierarchy is
  T-15's worksheet.
- An item has one trade and one work package. Splitting one item's quantity across two packages means two items.
- The totals are for the active drawing's measurements, like the rest of the takeoff items screen. They are not a
  project-wide roll-up across drawings.
- The preview and totals tables follow the metric or imperial choice. The CSV stays metric, as before.
- Headless Chromium on a development server. No production, native or hardware claim. No standard is encoded, no
  qualified review has been done and Jev review is pending.

## Proposed register wording (for the chief)

> - [ ] **T-06 Trade and work-package classification** - Reclassification updates totals without duplicate measurements.
> State: partial (w-field 2026-10-29; Jev review pending).
>
> Each takeoff item can have one trade and one work package, typed or picked from the names in use. A name typed in
> another case joins the group already in use. The takeoff shows totals by trade and by work package, unit by unit, with
> the items that have none in their own row. A check line under each table confirms that the rows add up to the item
> totals and that each counted measurement is in one row only; it becomes an alert if not.
>
> Reclassifying changes only the item's field. Its whole quantity moves to the other total, and no measurement or
> assignment is created, removed or changed. Reclassifying one item, several chosen items after a preview, or a whole
> group by renaming it is one undo step. The preview shows each item, each total before and after, the unchanged whole
> and the unchanged count of measurements. Both CSV exports carry Trade and WorkPackage columns once an item has either.
>
> A seeded sequence of 160 random reclassifications, assignments, undos and redos keeps every counted measurement in
> exactly one trade row and one work package row. In headless Chromium at desktop 1280x800 and tablet 834x1112 (23 checks
> each, 0 browser errors, 18 captures read), the following were all done with real input: two items with trades and
> packages typed, one moved by typing, both moved after a preview, undo and Ctrl+Y, a rename that merges two trades and
> Ctrl+Z, a measurement moved between trades, and both CSVs read back. The runs and the measurement list were equal to
> the start after every step. Two expected-red runs fail: a double count, caught by the check line, and a move that is
> not an undo step.
>
> Code commits `3d6035e1`, `7ca1f639`. Code: `src/studio/takeoffTrades.ts`; `src/studio/domain.ts`;
> `src/studio/store.ts`; `src/studio/takeoffItems.ts`; `src/studio/TakeoffItemsView.tsx`;
> `src/studio/TakeoffItemsPanel.tsx`; `src/studio/takeoffBulk.test.ts`. Proof:
> `proof/growth/2026-10-29-t06-trade-packages/README.md`.
>
> Remaining:
> - names are typed, so a misspelling is a separate group until renamed;
> - one trade and one work package per item;
> - no NRM, Uniclass or CSI standard is encoded (cost codes are T-15);
> - totals are for the active drawing only.
>
> No production, native or hardware claim; Jev review pending. Earlier assessment: gap (assessed 2026-09-10).

## Delivered with T-02 (2026-10-30)

T-06 is delivered together with T-02 on `feature/takeoff-t02-axes`, which is stacked on this branch and has merged integration waves
12, 13a and 14. The same journey was re-run, unchanged, on that branch's tip `1f08d79a`, in its own folder:
`proof/growth/2026-10-30-t02-t06-reprove-T-06/README.md`. It passes 23 of 23 steps at each size, step for step the same as here.
The ticked rows the two changes expire were re-run once, for both; see `proof/growth/2026-10-29-t02-stretched-scans/README.md`.
