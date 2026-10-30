# E-08 Per-component columns in the cost-plan CSV (2026-10-29, worker w-quality)

Branch `feature/qs-e08-component-csv` in `C:\repos\xray-engine-w-quality`, from wave 13a's code tip `60daad7c1`.

- **Code commit:** `c0a18600a`. The evidence follows it.
- **Row:** E-08 ("Material, labour and plant build-ups"). It stays partial (see Limits).
- **Expiries: none newly.** `tests/newly-expired.mjs 60daad7c1` (copied from the C-08 package) reports 0 rows newly expired by this branch (`tests/newly-expired.txt`). The eleven expired rows it lists were already expired at `60daad7c1`, before their re-pin. The change touches only the quantity-surveying export, not the pricing files.
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

E-08's last update said: "Remaining: No per-component CSV columns; no reusable assembly library; production-built or native qualification not done."

This delivery closes the first part.

## What changed

`src/studio/industries/quantity-surveying/qsPackageExport.ts`, the cost-plan package's `schedule.csv`.

**When an item is an assembly**, the CSV gains one group of columns per assembly component, in the rate's component order. There are as many groups as the largest assembly has. Each group holds:
- `Component N`, `Component N kind`, `Component N units per measured unit`, `Component N basis`;
- `Component N quantity`, `Component N unit`, `Component N net`, `Component N markup`, `Component N tax`;
- `Component N rate`, `Component N currency`, `Component N source`, `Component N book revision`, `Component N source line`.

After the groups comes `Assembly rate (net per measured unit)`.

**Where the values come from.**
- Each group is the component's build-up line, so its net, markup and tax are the figures the worksheet and the PDF audit trail show, together with the supplier line it is pinned to.
- An item with fewer components leaves the later groups empty.
- The existing Material, Labour and Plant columns still hold each kind's total, so the main line plus that kind's components.

**When no item is an assembly**, nothing is appended, so those exports keep their exact columns.

**Reopening.** A package is reopened by rebuilding its CSV and comparing it byte for byte. A package exported with assembly components before these columns existed has the older layout, so reopening accepts either the current layout or that earlier one, exactly. A changed figure is refused either way.

## Evidence

### Unit tests

`src/studio/industries/quantity-surveying/qsBuildUpExport.test.ts` (`gates/unit.log`) gains 2 tests.

**1. Two components (Rails, material; Fixing labour, labour).**
- The header is the base columns, then the build-up columns, then two groups and the assembly rate.
- Rails: 0.5 per m, 1.65 ea, net 20.63, markup 4.13, rate 12.5, line 5. Fixing labour: 0.2 per m, 0.6 h, net 24.00, markup 4.80, rate 40, line 3.
- The assembly rate is the net per measured metre.
- The Material and Labour columns are the main line plus their component.

**2. Reopening.**
- A package whose CSV has the component columns removed (the earlier layout), resealed, still reopens.
- One whose component net was changed from 20.63 to 20.64 is refused: "does not reconcile".

**Fails today.** Against the code at `05937e5d9` (the same `qsPackageExport.ts` as `60daad7c1`), 2 of 4 fail (`gates/tests-before-fix-at-05937e5d.log`).

**Mutations.** All 7 break-on-purpose mutations of `qsPackageExport.ts` turn the tests red (`gates/mutations.json`):
- the columns never appended;
- the main lines taken instead of the components;
- the quantity showing the units per measured unit;
- the markup showing the net;
- the assembly rate left out;
- the earlier layout no longer recognised;
- any CSV accepted.

### Browser runs

`browser/e08-component-csv.mjs` writes `browser/e08-csv.json`: PASS, 2 runs, 10 checks, 6 captures, 0 browser errors. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

**Setup**, as in `proof/growth/2026-10-29-e08-assembly-rate`:
- The synthetic SC10 job is seeded with one extra supplier line (RAIL) and the 5 m wall is bound.
- With real clicks and keys, the rate gets material, hourly labour, hourly plant and three components: Rails (material, 0.5 per m), Capping crew (labour, 0.1 h per m) and Auger (plant, 0.05 h per m).
- Cost revision 1 is saved: net 434.56.

**Under test**, with real clicks and keys:
1. **The package.** The export details are typed, the delivery state chosen with the keyboard, and "Prepare package from saved revision" pressed. The timestamps are taken at run time, because neither may predate the revision.
2. **The CSV.** "Download CSV" gives `schedule.csv`. Its row has three component groups whose label, quantity, unit, net, markup and tax equal the worksheet's three build-up component rows:
   - Rails 2.75 ea, 34.38, 6.88, 4.13;
   - Capping crew 0.5 h, 20.00, 4.00, 2.40;
   - Auger 0.25 h, 25.00, 5.00, 3.00.

   Each group names its kind, units per measured unit, basis, rate (12.5, 40, 100), currency, source, book revision and source line. The assembly rate is 86.91 and the net 434.56.
3. **Reopening.** "Download package ZIP" gives the package, which reopens in the app with all eight files verified, schedule.csv included.

**Captures** (`runs/*`). I inspected all six:
- `01-package-prepared.png`
- `02-schedule-csv-assembly-columns.png`: the CSV row's assembly columns drawn as a table in the browser
- `03-package-reopened.png`

### Red run

`browser/e08-csv-red-columns-not-appended.json`: the component columns are never appended. It fails at both sizes; the CSV capture shows the row with only its main columns.

### Gates

See `gates/gates.txt`.

### Re-run on the merged tree (2026-10-30)

The branch has since merged integration `b614b730c` (`2f992527a`) and `7683fbe5d` (`28cd4e335`, waves 26 to 29, `9253473d` inside it). They change no file of this slice; they do change `QuantityDraftPanel.tsx` and two quantity-surveying tests. So the journey was run again, unchanged, at `41b001027`: `browser/e08-csv.json` and `runs/*` now hold that run (the first run at `c0a18600a` is in git history). PASS, 2 runs, 10 checks, 6 captures, no browser errors, the same figures: three component groups equal to the worksheet's build-up rows (Rails 2.75 ea 34.38 / 6.88 / 4.13; Capping crew 0.5 h 20.00 / 4.00 / 2.40; Auger 0.25 h 25.00 / 5.00 / 3.00), rates 12.5, 40 and 100, assembly rate 86.91, net 434.56, and the package reopens with all eight files verified. I opened all six new captures: the prepared files with the three download buttons, the CSV row's three component groups (14 columns each) and the assembly rate drawn as a table, and the reopened package's eight files with their sizes and SHA-256. The unit suite `qsBuildUpExport.test.ts` is 4/4 on the merged tree, and the delivery's gates at `41b001027` are in `proof/growth/2026-10-29-quote-pdf-label-wrap/gates/gates.txt` (5613 tests, 0 fail; tsc and build exit 0; planning 34/34). E-08 is partial, so no expiry applies to it; the red run was not repeated because the slice's code did not change.

## Limits

E-08 stays partial.
- **No reusable assembly library.**
- **No production-built or native qualification.**
- **Spreadsheet layout.** The component groups are wide (14 columns each). A spreadsheet user reads them per item row; there is no one-row-per-component sheet.

## Proposed register wording

**E-08:** stays partial. Append:

"Update 2026-10-29 (w-quality; stays partial): The cost-plan package's schedule.csv gives each assembly component its own columns (name, kind, units per measured unit, basis, quantity, unit, net, markup, tax, rate, currency, source, book revision, source line) and the assembly rate, appended only when an item is an assembly; a package exported before these columns still reopens, and a changed component figure is refused. In the browser at both sizes the CSV of a 5 m wall with Rails, Capping crew and Auger matches the worksheet's build-up lines exactly, shows the assembly rate 86.91, and the package reopens verified. Code commit `c0a18600a`. Proof: `proof/growth/2026-10-29-e08-component-csv/README.md`. Remaining: no reusable assembly library; production-built or native qualification not done."
