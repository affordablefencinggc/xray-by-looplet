# E-15 Percentage preliminaries and each item on the sealed quote (2026-10-29, worker w-quality)

Branch `feature/pricing-e15-percent-items` in `C:\repos\xray-engine-w-quality`, from integration `07a71cc8d`.

Code commits:
- `93ae1877b`: percentage items, and items listed on the quote.
- `6007838b1`: the item row indent and the declaration checkbox size.

The evidence follows them.

- **Row:** E-15 ("Preliminaries and site allowances"). It stays partial (see Limits).
- **Expiries:** 10 rows.
  - Verified E-01, E-02, E-04, E-07, E-10, E-11, E-12 (`priceBooks.ts`, the shared library schema).
  - Verified E-05 (`priceBooks.css`).
  - Verified E-13 (`estimateComposition.ts`, `quotePdf.ts`).
  - Ticked E-03.

  See `gates/gates.txt`. The chief re-pins them (option b). The E-06 branch (`feature/pricing-e06-removal-history`) expires the same eight E rows through the same two files.
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

E-15's remaining text: "Partial: items are typed amounts or a weekly rate times weeks. There is no build-up of a preliminary from measured quantities or as a percentage of measured cost, and E-08 build-ups are not linked. A sealed quote and its PDF show preliminaries as one merged line per currency and tax group, not each item."

This delivery closes two of those parts:
- a percentage of the measured cost;
- each item on the sealed quote and its PDF.

Building a preliminary up from measured quantities, and linking E-08 build-ups, remain.

## What changed

### A preliminary can be a percentage of the measured cost

`preliminaries.ts`, with the schema in `priceBooks.ts`.

- **The new kind.** A preliminary now has three kinds: fixed amount, time-related (weekly rate times weeks), and percentage of measured cost.
- **What the percentage is taken of.** The measured lines in the item's own currency and tax group (for example AUD, tax excluded 10%), after escalation and before conversion, discount, contingency, margin and tax.
  - Other preliminaries are not in the base.
  - The amount is rounded up to the cent, like a time-related item.
  - The base follows the worksheet: adding or removing a measured line changes the amount.
- **The percentage.** It is typed with up to two decimals and is at most 100.
- **Refusals.** Adding such an item is refused when no measured line is priced in its group ("No measured lines are priced in AUD, tax included, so a percentage has nothing to apply to."), or when that group's lines use different decimal places.
- **Fields.** A percentage item carries only its percentage, not an amount or a weekly rate.
- **Composition.** A percentage item composes exactly as a fixed item of the amount it works out to: it enters with the other preliminaries after escalation and conversion, and before discount, contingency, margin and tax.
- **What the estimator sees.** The form (`PreliminariesSection.tsx`) has the kind "Percentage of measured cost" and a "Percent of measured cost" field. Each item card shows the amount and how it was worked out, for example "Scaffolding allowance: AUD 34.64 | Percentage of measured cost: 3.33% of measured AUD 1039.99".

### Each preliminary item is on the breakdown, the sealed quote and its PDF

`estimateComposition.ts`, `quotePdf.ts`.

- **Recording.** Each preliminary item (label, how it was worked out, amount) is recorded on its preliminaries component. The math is unchanged: the merged amount is still converted once, so totals are exactly as before.
- **The breakdown.** It lists each item under its subtotal as an "of which" row, for example "of which: Scaffolding allowance (3.33% of measured AUD 1039.99) 34.64".
  - Item rows are detail, not added again: the rows still add to the total.
  - A converted preliminary's items are listed in their own currency, "before conversion".
- **Checking.** The seal's check now also refuses items that do not add to their subtotal.
- **Older quotes.** A quote sealed before this has no items. It still verifies, and its breakdown prints exactly as before.
- **On screen.** Item rows are indented and in the muted text colour (`priceBooks.css`, a row-kind rule), in both the review before issue and the issued quote.
- **The PDF.** The issued quote PDF prints each item indented 12 pt under its subtotal, in its own currency when converted.

### Found on the way

The "This cost is not already inside a measured rate" checkbox in the preliminary form drew as a 44 px box. It now takes the size of the keep checkboxes (`6007838b1`). This is the same stylesheet line the E-06 branch changes, in the same way.

## Evidence

### Unit tests

`src/studio/pricing/preliminaries.test.ts` (`gates/unit.log`) gains 8 tests:
1. **Rounding up.** 1040.00 x 3.33% = 34.632 gives 34.64; the same base kept to three decimals gives the same; the basis text is "3.33% of measured AUD 1040.00", where the AUD lines are counted and the USD lines are a different group.
2. **Same as fixed.** A percentage item composes exactly as a fixed 34.64 item, step by step.
3. **The base follows the worksheet.** Another measured line gives 51.95; no measured line in the group gives 0. Adding is refused in an empty group, both tax excluded and tax included.
4. **Field rules.** The percentage is required; an amount is refused; 100.01, three decimals and 0 are refused; 100 is accepted.
5. **The breakdown.** It lists fixed, time-related, percentage and a converted USD item under their subtotals, with the converted item in USD. The non-item rows still add to the total.
6. **Tampering and old seals.** A changed item amount fails the check. A group with no items, as sealed before this, verifies and prints exactly its old rows.
7. **The PDF.** The sealed quote PDF prints each item, including "of which: Crane hire (fixed; USD, before conversion) USD 100.00".
8. **The form.** It offers the kind and is complete only with a percentage; the declaration checkbox and the item-row CSS are in place.

**Fails today.** Against the code at `07a71cc8d`, 8 of the 20 tests fail (`gates/tests-before-fix-at-07a71cc8.log`).

**Mutations.** All 13 break-on-purpose mutations turn the tests red (`gates/mutations.json`). Among them:
- rounding down;
- a base that ignores its decimals, takes every currency, or is taken before escalation;
- an empty group not refused;
- items added to the reconciling sum, not checked, not listed, or not kept;
- a converted item not marked with its currency, in the breakdown or in the PDF.

### Browser runs

`browser/e15-percent-items.mjs` writes `browser/e15-items.json`: PASS, 2 runs, 16 checks, 8 captures, 0 browser errors, source `6007838b1`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time and real clicks and key presses.

1. **Setup.** A typed line "Synthetic fence", 7 each at 148.57 AUD, tax excluded 10%: 1039.99.
2. **The items.** "Site establishment", fixed 500.00, and "Scaffolding allowance", 3.33% of measured cost. The card shows "AUD 34.64" and "3.33% of measured AUD 1039.99" (34.631667 rounded up), and the declaration checkbox is 22 px.
3. **The refusal.** "Hoarding allowance", 2% in AUD tax included, is refused with the reason, and nothing is added.
4. **Review quote for issue.**
   - The breakdown shows Preliminaries and site allowances 534.64, with "of which: Site establishment (fixed) 500.00" and "of which: Scaffolding allowance (3.33% of measured AUD 1039.99) 34.64" under it.
   - The item cells are indented 28 px against the subtotal's padding.
   - The total is 1732.09: 1039.99 + 534.64 = 1574.63, plus tax 157.46.
5. **The issued quote.** Approved and marked as issued: the sealed breakdown has the same rows and the total 1732.09.
6. **The issued quote PDF**, downloaded and read back with pdfjs:
   - "Preliminaries and site allowances" with AUD 534.64;
   - both "of which" rows 12 pt to the right of it and below it, with AUD 500.00 and AUD 34.64;
   - AUD 1732.09 printed.
7. **Reload.** After a reload the sealed breakdown is the same.

**Captures** (`runs/*`). I inspected all eight:
- `01-percentage-item.png`
- `02-empty-group-refused.png`
- `03-review-breakdown-items.png`
- `04-sealed-breakdown-items.png`

### Red runs

Both fail at both sizes, as expected. Each was made by breaking one line in the working tree and restoring it with `git checkout`, and I inspected their failure captures.
- **`browser/e15-items-red-items-not-listed.json`.** Items are not kept on the component: the review breakdown shows Preliminaries 534.64 with no item rows under it, as before this change.
- **`browser/e15-items-red-percent-rounds-down.json`.** The percentage rounds down: the card shows AUD 34.63, and the scenarios section's base becomes 1732.08.

### Gates

See `gates/gates.txt`.

## Limits

E-15 stays partial.
- **Measured quantities.** There is still no build-up of a preliminary from measured quantities (for example scaffolding per square metre of a takeoff item), and E-08 build-ups are not linked.
- **The percentage base.** A percentage is taken of the measured lines in its own currency and tax group only, not of the whole estimate across groups, and not of other preliminaries.
- **Rounding.** The base is the escalated measured cost; the percentage is rounded up to the cent once per item.
- **Mixed decimals.** A group whose measured lines use different decimal places refuses a percentage item.
- **Observed, not changed** (`PriceBookPanel.tsx`, which expires 14 rows when edited): above the sealed breakdown, the quote review's line summary reads "AUD 1143.99 including AUD 104.00 tax (subtotal 1039.99)". That is the measured lines only, while the breakdown's total with preliminaries is 1732.09. The summary hides its totals only when escalations, adjustments or a sealed currency are set, not when preliminaries exist. This was already so before this change.

## Proposed register wording

**E-15:** stays partial. Append:

"Update 2026-10-29 (w-quality; stays partial): A preliminary can be a percentage of the measured cost: the escalated measured lines in its own currency and tax group, rounded up to the cent, refused when no measured line is in that group, and following the worksheet as lines change. Each preliminary item is now listed under its subtotal (fixed, weekly rate x weeks, or the percentage and its base) in the estimate breakdown, the sealed quote and the issued quote PDF, as detail rows that are not added again; the seal check refuses items that do not add to their subtotal, and quotes sealed earlier still verify. In the browser at both sizes 3.33% of AUD 1039.99 gives 34.64, a percentage in a group with no measured lines is refused, and the issued quote shows and prints Site establishment 500.00 and Scaffolding allowance 34.64 under Preliminaries 534.64 with a total of 1732.09, kept after a reload. Code commits `93ae1877b`, `6007838b1`. Proof: `proof/growth/2026-10-29-e15-percent-items/README.md`. Remaining: no build-up from measured quantities and no link to E-08 build-ups; a percentage is of its own currency and tax group only."
