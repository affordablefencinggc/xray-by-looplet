# E-15: one currency and tax group is one group whatever precision its sources keep (Codex A finding 12; 2026-10-30, worker w-quality)

Branch `feature/qs-e08-component-csv` in `C:\repos\xray-engine-w-quality`, carrying integration `7683fbe5d` (merged at `28cd4e335`).

- **Code commits:** `a72f30941` (the fix and its tests), `ab792821d` (a test that catches the one guard the first suite run did not).
- **Rows:** E-15 (the finding is filed against it); E-13 and E-11 share the composition code. Nothing is claimed verified; Jev review is pending.
- **Expiries:** E-13 (`estimateComposition.ts`, `estimateComposition.test.ts`) and E-11 (`scenarios.ts`, `scenarios.test.ts`) are newly expired by this change (`../2026-10-29-quote-pdf-label-wrap/gates/gates.txt`). Not re-pinned here.
- **No new test file.** The tests are in `estimateComposition.test.ts`, `preliminaries.test.ts` and `scenarios.test.ts`, all in the manifest.
- Gates for the whole delivery: `../2026-10-29-quote-pdf-label-wrap/gates/gates.txt`.

## What was wrong (measured)

Codex A review, `review-2026-10-29/codex-t2.md` section 12: measured lines were grouped with their source's decimal places and each preliminary entered at two; the group key kept the decimals, so one currency and tax treatment could become two groups and be taxed apart.

The finding's own input (an AUD price-book line at rate 0.005 x 1 kept to 3 decimals, and a fixed AUD 0.01 preliminary, both tax excluded at 10%), composed by the code before the fix (`gates/equivalence.log`):
- before: two AUD groups, `AUD 3 dp: net 0.005, tax 0.001, total 0.006` and `AUD 2 dp: net 0.01, tax 0.00, total 0.01`;
- after: one group, `AUD 3 dp: net 0.015, tax 0.002, total 0.017` (0.0015 rounded half up once).

Two more cases of the same class, found while fixing it, both measured red before the fix (`gates/tests-before-fix-at-28cd4e33.log`, 44 tests, 5 fail):
- a percentage preliminary over measured lines kept to different decimals was refused when added, and one added earlier fell silently to 0.00 once a finer line joined its group ("10% of measured AUD 0.00");
- a tender scenario that adds a line kept to more decimals than the base composed as two groups with the same key, so the comparison dropped one.

## What changed (`a72f30941`)

- `src/studio/pricing/estimateComposition.ts`: the merge key is currency, tax basis and tax percent only. A group is composed at the finest precision among its components; each component's converted amounts are carried up to it exactly (times a power of ten), so tax is taken once on the whole net. `toDecimals` stays the precision the component was converted at, so a reviewed conversion still rounds where it was reviewed to (USD 0.333 x 1.5 = 0.4995 -> AUD 0.50, held as 0.500). The independent check (`verifyComposedGroup`) scales each component from its recorded `toDecimals` to the group's, refuses a component finer than its group, and refuses an unconverted component whose precision is not its source's. A group recorded before this change has every component at the group's precision, so its factor is one and it is checked as before. The components keep their keys in the same order.
- `src/studio/pricing/preliminaries.ts`: the measured base of a percentage item sums its group's lines exactly at the finest precision among them (10 x 1.00 + 3 x 0.333 = 10.999; 10% = 1.0999, rounded up to 1.10). The "different decimal places" refusal is gone because there is nothing left to refuse.
- `src/studio/pricing/scenarios.ts`: a scenario row compares the base and scenario totals at the finer of their two precisions (base 11.00 -> 11.000; option 12.099; delta 1.099).

**Unchanged where every source keeps one precision.** `tests/equivalence.mjs` composes eleven synthetic libraries with the code before the fix (copied from `28cd4e335` to a temporary folder) and with the fix, and compares the JSON byte for byte: the E-13 example to AUD and without a target, no conversion recorded, tax included, tax included and excluded in one currency, fixed, time-related and percentage preliminaries, a converted USD preliminary, three decimals throughout, four decimals, zero decimals, and the E-11 scenario comparison: 11 of 11 the same (`gates/equivalence.log`). The sealed-quote PDF byte goldens in `quoteSeal.test.ts` stay green.

## Evidence

### Unit tests
- After the fix (`gates/unit.log`): `estimateComposition`, `preliminaries`, `scenarios` and `quoteSeal` suites, 61 tests, 61 pass. The finding-12 tests: the finding's input (one group, 0.015 / 0.002 / 0.017, rows reconcile, the item keeps its own two decimals); two books kept to 2 and 3 decimals (10.999, tax 1.100, 12.099; a forged record restating the two-decimal line's precision is refused); a USD line converted to two decimals joining a native AUD group kept to three (0.505, tax 0.051, 0.556; a tampered converted amount and a component finer than its group are refused); the percentage base across precisions, including the item added before the finer line joined (1.10, not 0.00) and a second item now accepted (0.55); the scenario row at three decimals.
- **Broken on purpose** (`tests/red-mutations.mjs`, `gates/mutations.json`): 8 mutations, each alone, each red; the suites are 60/60 after each restore (the run was at `ab792821d`, before finding 14's commit, which touches none of these files). The decimals back in the key (the finding as reported, 5 tests red); no carry-up; the coarsest precision instead of the finest; the check without the scale; the check accepting a component finer than its group; the check accepting an unconverted component whose precision is not its source's; the percentage base falling back to nothing; the scenario row without the carry-up. The sixth was green on the first run, so `ab792821d` added the forged-record test that catches it.

### Browser journey (`browser/one-group.mjs`)
Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses; the price file is chosen through the file input. Fixture `fixtures/aud-three-decimals.csv` (one synthetic rate: Synthetic site sign, ea, 0.005). Import price sheet with amount decimal places 3 and tax excluded 10%; Library > Browse > Use rate, quantity 1, Add reviewed priced line; a fixed AUD 0.01 preliminary, tax excluded 10%; Review quote for issue; Download draft quote PDF; Mark quote as issued; Download issued quote PDF; reload.
- **Green** at `41b001027` (`browser/one-group.json`; fixture SHA-256 `e3473536000d3b354cfafc4652f8df7f6f34f0b57e945a473a0363fa591b6439`, LF line ends as the repository stores it): PASS, 2 runs, 12 checks, 8 captures, 4 PDFs saved in `runs/<viewport>/`. At both sizes: the review shows one "Estimate breakdown (AUD)" table: Subtotal AUD 0.005, Preliminaries and site allowances 0.010, of which: Site sign allowance (fixed) 0.01, Tax 10% (once, on the final net) +0.002, Total AUD 0.017; the draft and the issued PDF, read back with pdfjs-dist in node, print the same single breakdown and `Total AUD 0.017`, one tax line, never "These groups are not added together" and never 0.006; the sealed approval holds the one group and says "Seal verified: the content still matches its hash and the total reconciles.", and again after a reload. No browser errors.
- **Expected red** with `estimateComposition.ts` from `a72f30941^` in the working tree (`browser/one-group.red.json`, `runs-red/`): failed at both sizes at the first check: two AUD tables, `Subtotal AUD 0.005 ... Tax +0.001, Total 0.006` and `Preliminaries 0.01 ... Tax +0.00, Total 0.01`. Restored with `git checkout` afterwards.

### Captures (each opened and looked at)
- `runs/*/01-review-one-group.png`: one "Estimate breakdown (AUD)" table with the rows above and Total AUD 0.017.
- `runs/*/02-draft-pdf-page-1.png`, `04-issued-pdf-page-1.png`: page 1 drawn by pdf.js: the line "Synthetic site sign (QA-SIGN) 1 ea 0.005 AUD 0.005", then one breakdown ending `Total AUD 0.017`; the provenance line names the three-decimal book and the CSV's SHA-256.
- `runs/*/03-sealed-one-group.png`: "Approved estimate | Rev A" with the single table; at the tablet size the "Seal verified" line is in view; at the desktop size it is just below the fold and was read from the page text.
- `runs-red/*/01-review-one-group.png`, `99-state-at-the-failing-check.png`: two "Estimate breakdown (AUD)" tables, the first ending Tax +0.001 and Total 0.006, the second starting Preliminaries 0.01 (desktop shows both; tablet shows the first, the second is below it).

## Limits
- A group's precision is now the finest of its sources, so a group that mixes 2- and 3-decimal sources prints three decimals. Cost control (E-14) still accepts two-decimal groups only, as before; a three-decimal group was already refused there.
- `pricedWorksheetTotals` in `priceBooks.ts` (the line totals a quote prints when it has no composed breakdown) still groups by decimals; it is outside this finding and `priceBooks.ts` is listed by many ticked rows. With mixed precision the composed estimate and those line totals differ, so the panel shows the composed estimate (as it does whenever they differ).
- Development browser and node only. Jev review is pending.

## Proposed register wording

**E-15** (partial; stays partial for its own items): "Codex A finding 12 closed 2026-10-30 (w-quality): one currency and tax group is one group whatever precision its sources keep; a 3-decimal AUD 0.005 line and an AUD 0.01 preliminary, both tax excluded 10%, compose to one group, 0.015 + tax 0.002 once = 0.017 (they were two groups, 0.006 and 0.01). A percentage preliminary is taken of the exact sum of lines kept to different decimals (it was refused, or fell to 0.00 when a finer line joined later). Single-precision estimates compose byte for byte as before. In the browser at both sizes the review, the draft PDF, the sealed quote and its PDF show the one group and 0.017, and the seal verifies after a reload. Code commits `a72f30941`, `ab792821d`. Proof: `proof/growth/2026-10-30-e15-one-group-precision/README.md`."

**E-13** (verified; the chief re-pins): "2026-10-30: the composition keeps one group per currency and tax treatment across source precisions (Codex A finding 12); single-precision results are byte for byte unchanged. Code commit `a72f30941`. Proof: `proof/growth/2026-10-30-e15-one-group-precision/README.md`."

**E-11** (verified; the chief re-pins): "2026-10-30: a scenario that adds a line kept to more decimals than the base is compared with it at the finer precision (Codex A finding 12; it was two groups with one key). Code commit `a72f30941`. Proof: `proof/growth/2026-10-30-e15-one-group-precision/README.md`."
