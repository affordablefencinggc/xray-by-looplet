# E-08 Assembly rate from separately editable components (2026-10-29, worker w-quality)

Branch `feature/pricing-e08-assembly` in `C:\repos\xray-engine-w-quality`, from integration 3c9f2d91.

Commits:
- `c3a2a9e2f`: the code and tests.
- `74d361764`: one more test.
- `1514d1c54`: the build-up table, reserved names, and the plant line fix.

This follows the chief's option (b). The change expires the verified row E-09 (see `gates/gates.txt`), which the chief re-pins at merge. Nothing here edits the register. Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The E-08 register row ends: "broader assemblies (the acceptance asks for an assembly rate) ... remain". Before this change, a contractor rate could hold one material, one labour and one plant line. Anything else had no place.

## What changed

**`qsRateBook.ts`**
- A rate revision can carry an optional list of up to 20 assembly components. Each component has:
  - a name;
  - a kind: material, labour or plant;
  - a pinned supplier line (book, revision, source line);
  - the supplier units it uses per measured unit;
  - a stated basis.
- Each component is priced from its own supplier line:
  - It uses the same rounding as the main lines: half up per component, then markup, then tax on markup.
  - Wastage applies to material components, the same as it does to the main material.
  - The yield factor and labour hours still apply to the main lines only.
- Each component's net goes into the material, labour or plant total for its kind.
- A priced item then carries:
  - `componentSources`, the resolved supplier records;
  - `buildUp`, one line per main line and per component, with quantity, net, markup and tax.
- The nets and markups of the build-up lines sum to the item net, and the tax lines sum to the item tax.
- `qsAssemblyRateMinor` gives the assembly rate: the item net divided by the measured quantity, rounded half up to the cent. It is for display only and never used to price anything.
- What is refused:
  - an empty component list;
  - an unknown kind;
  - zero units per measured unit;
  - two components with the same name;
  - a component named Material, Labour or Plant (those names are the main lines);
  - a missing supplier line;
  - pricing a component rate without its resolved source.
- A rate without components produces exactly the same snapshot as before. The frozen golden test still passes, and no `buildUp` or `componentSources` field is written.

**`qsDeltaComparison.ts`**: the old-rate counterfactual prices the components as well. A change in quantity alone therefore puts nothing in the rate column.

**`qsPackageExport.ts`**: the PDF source and rate audit trail lists each component with its basis, its supplier line, and its own quantity, net and markup.

**`QSWorksheet.tsx` and `QSWorksheet.css`**
- Rate definition has a new "Assembly components" section, with "Add assembly component" and, for each component:
  - its name and kind;
  - a supplier picker (book, revision, line), with the selected rate's details shown;
  - its supplier units per measured unit;
  - its basis;
  - "Remove component N".
- Saving appends the next rate revision, as before.
- In the cost breakdown, an item with components gets a full-width row under it. The row shows "Assembly rate AUD x net per m" and a build-up table (component, kind, quantity, net, markup, tax / GST), with a footer: "Components sum to net AUD x".
- The plant line under the item now shows the main plant net, not the plant total including plant components.

## Evidence

### Unit tests

All 67 pass (`gates/unit.log`).

New tests in `qsBuildUp.test.ts`, worked by hand:
- **Reconciliation at 5 m.** The rate has material, hourly labour and hourly plant, plus three components:
  - Rails: material, 0.5 each per m, at 12.50 each.
  - Capping crew: labour, 0.1 h per m, at 40 an hour.
  - Auger: plant, 0.05 h per m, at 100 an hour.

  The build-up is:

  | Line | Quantity | Net | Markup | Tax |
  |---|---|---|---|---|
  | Material | 5.775 m | 57.75 | 11.55 | 6.94 |
  | Labour | 2.5 h | 100.00 | 20.00 | 12.00 |
  | Plant | 1.25 h | 125.00 | 25.00 | 15.00 |
  | Rails | 2.75 ea | 34.38 | 6.88 | 4.13 |
  | Capping crew | 0.5 h | 20.00 | 4.00 | 2.40 |
  | Auger | 0.25 h | 25.00 | 5.00 | 3.00 |

  This gives net 434.56, GST 43.47 and total 478.03. The assembly rate is 86.91 per m (434.56 / 5 = 86.912).
- **Exact shape kept.** A rate without components keeps its exact shape, and every refusal listed above is checked.
- **Editing one component.** Changing Rails to 1 each per m changes only the Rails line, to 5.5 ea and net 68.75. Labour and plant are unchanged. In the revision comparison, a quantity change puts 0 in the rate column.
- **Round trip and tampering.** The snapshot round-trips. A tampered build-up line, or a missing component source, is rejected because it "does not reconcile".

New test in `qsBuildUpExport.test.ts`: the PDF audit trail reads "Assembly component Rails (material): 0.5 ea per measured unit; basis: ...", then "line 5; rate 12.5 AUD/ea", then "quantity 1.65 ea; net 20.63; markup 4.13."

Ten break-on-purpose mutations all turn the tests red (`gates/mutations.json`). They are:
- component nets dropped;
- component markup dropped;
- no wastage on material components;
- plant counted as labour;
- the build-up always written;
- duplicate names accepted;
- the assembly rate rounded down;
- the source count not checked;
- the counterfactual without components;
- the PDF without components.

### Browser runs

`browser/e08-assembly.mjs` writes `browser/e08.json`: PASS, 2 runs, 18 checks, 6 captures, 0 browser errors, source `1514d1c54` with no uncommitted changes. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

**Setup** (not the behaviour under test):
- The synthetic SC10 job from the E-08/E-09 package is seeded in the page, plus one invented supplier line: RAIL, each, 12.50.
- The 5 m wall is bound to its measured entity using the earlier package's form helpers.

**Under test**, with real clicks and key presses only:
1. The rate form is filled in: material, hourly labour with 0.5 h, hourly plant with 0.25 h, yield 1.05, wastage 10, markup 20, and the three components.
2. Save rate revision. The build-up row lists six lines, with "Rails / Material / 2.75 ea / AUD 34.38 / AUD 6.88 / AUD 4.13". The base total is 47803 cents, "Components sum to net AUD 434.56", and the assembly rate is 8691 cents per m.
3. Save immutable cost revision 1.
4. Rails is changed to 1 each per m and saved as rate revision 2. Exactly one build-up line changes: "Rails / Material / 5.5 ea / AUD 68.75 / AUD 13.75 / AUD 8.26". The total is 52340 cents and the assembly rate is 9516 cents per m. Both were worked by hand: net 475.80, GST 47.60.
5. After a reload, the durable draft record holds:
   - rate revision 1 with Rails 0.5;
   - rate revision 2 with Rails 1;
   - cost revision 1, total 47803, with all six build-up nets.

**Captures** (`runs/*`). I inspected all six:
- `01-assembly-components-form.png`: component 1 (Rails, Material, line 5 RAIL 12.5 AUD/ea with its source details, 0.5, its basis).
- `02-build-up-revision-1.png`: the assembly rate AUD 86.91 net per m and the six-line table summing to net AUD 434.56.
- `03-build-up-after-editing-rails.png`: Rails 5.5 ea, AUD 68.75; net AUD 475.80; rate AUD 95.16.

On the tablet the whole build-up table is visible. On the desktop the cost breakdown sits in its existing horizontally scrolling region, so the Net, Markup and Tax columns of the build-up are cut off at the right edge and are reached by scrolling that region. The checks read the values from the page, not the capture.

### Red runs

Both fail at both sizes, as expected:
- `browser/e08-red-components-not-saved.json`: the worksheet leaves the components out of the saved rate. The build-up check finds no lines (`[]`).
- `browser/e08-red-component-markup-dropped.json`: `qsRateBook.ts` leaves out component markup. The base total is 45262 cents instead of 47803.

Captures: `runs-red-*`.

### Gates

All green; see `gates/gates.txt`. Running proof-expiry shows the expected expiry of E-09.

## Limits

- **Desktop width.** At 1280x800 the build-up's money columns need a sideways scroll inside the cost breakdown (the existing layout of that region).
- **CSV columns.** The CSV export has no per-component columns. Its material, labour and plant totals include the components. The PDF audit trail lists each component.
- **No component library.** Components are entered per rate revision. There is no shared library of assemblies to reuse across items.
- **Yield and hours.** These apply to the main material and labour lines only. A component states its supplier units per measured unit directly.
- **Setup.** The browser setup seeds an in-memory job, the same as the 2026-10-22 package. The reload check therefore reads the durable draft record rather than re-opening the worksheet.
- **Not claimed.** No production, native or hardware claim is made.

## OWNER-QUESTIONs (safe defaults applied)

- **Should wastage apply to material components?** Default: yes, at the rate's one wastage percentage, the same as for the main material.
- **Should a component have its own markup?** Default: no. The rate's one markup percentage applies to every component, so a component cannot carry a hidden margin.

## Proposed register wording

**E-08 stays partial.**

Proposed text: "A contractor rate can be an assembly: besides its material, labour and plant, it can hold further named components of any kind. Each component pins its own supplier line and states its units per measured unit and its basis. The worksheet shows the assembly rate (net per measured unit) above a build-up table whose lines sum to the item net. Editing one component appends a rate revision that changes only that line. For a 5 m wall with three components the UI shows net 434.56, GST 43.47, a total of 478.03 and 86.91 per m. After Rails is edited it shows net 475.80 and 95.16 per m. Both rate revisions and the recorded cost revision are read back after a reload."

- Code: `c3a2a9e2f`, `74d361764`, `1514d1c54`.
- Proof: `proof/growth/2026-10-29-e08-assembly-rate/README.md`.
- Remaining: "No per-component CSV columns; no reusable assembly library; production-built or native qualification not done."
- If the reviewer judges the acceptance ("Assembly rate reconciles to separately editable components") met in the development browser, the row could move to verified once Jev's review is done. That decision is the chief's, not mine.

**E-09 needs only a re-pin.** Its behaviour (yield and labour hours, with the measured quantity kept) is unchanged: the main lines are priced exactly as before, and the frozen golden still matches.

To check this, the 2026-10-22 harness and its seed were copied unchanged into `proof/growth/2026-10-29-e08-assembly-rate-e09-recheck/browser/` and run at `1514d1c54`. The copy keeps the original package untouched and keeps the harness at the same folder depth, so its paths still resolve. The run passed at both sizes: total 37324 cents including plant 12500, 0 errors, 6 captures (`.../e09-recheck/runs/*`). I inspected the two `02-priced-with-plant.png` captures. They show AUD 373.24, material 57.75, labour 100.00, plant 125.00, material including wastage 5.775 m, and no build-up row. The chief's re-pin can run the original harness in place instead.
