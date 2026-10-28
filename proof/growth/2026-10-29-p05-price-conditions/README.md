# P-05 Price basis and availability: pack size, stock and delivery (2026-10-29, worker w-quality)

Branch `feature/pricing-p05-conditions` in `C:\repos\xray-engine-w-quality`, from integration 3c9f2d91. Code commit `a25bb3991`, test commit `293b06a10`, evidence after them.

This follows the chief's option (b). The change expires the 9 verified rows listed in `gates/gates.txt`, which the chief re-pins at merge. Nothing here edits the register. Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The P-05 register row says: "pack size, stock and delivery conditions are not modelled, and no researched price carries a basis because research cannot run."

## What changed

**`priceBooks.ts`**
- A supplier rate row can carry optional `conditions`: `pack`, `stock` and `delivery`, each up to 200 characters. The text is kept exactly as the supplier wrote it. Nothing is parsed, defaulted or inferred.
- A row without any stated condition has no `conditions` field at all, so existing rows and libraries are unchanged. An empty conditions object, a blank value and an unknown field are all refused.
- **Column matching.** The mapping gains three optional columns: `pack`, `stock` and `delivery`.
  - Older mappings without them still parse.
  - A condition column can never share a column with another field.
  - A condition column is suggested only when its heading names it, and never on a column a required field already uses:
    - Pack: "pack", "pack size", "pack qty", "pack quantity", "sold in".
    - Stock: "stock", "availability", "lead time", "stock status".
    - Delivery: "delivery", "freight", "delivery terms", "delivery conditions".
- **Import.** A blank cell, or no mapped column, means "not stated".
- **`priceConditionsText`.** Gives one line, e.g. "Pack: Bundle of 10 | Stock: In stock | Delivery: Included within 20 km", and writes "not stated" for anything missing.
- **CSV exports.** The revision CSV and the priced worksheet CSV add "Pack size", "Stock or lead time" and "Delivery" columns only when a rate states a condition. Exports without conditions keep their exact columns (tested).

**`PriceBookPanel.tsx`**
- **Import, "Match your columns".** Three optional selects: "Pack size (optional)", "Stock or lead time (optional)" and "Delivery (optional)", each with the choice "Not in this sheet", plus a one-line note.
- **Import preview and library rate table.** Both gain a "Pack, stock and delivery" column.
- **Priced line cards.** Each card for a supplier rate shows its conditions line. Rates the estimator typed in do not, because they have no supplier.

## Evidence

### Unit tests

All 30 pass (`gates/unit.log`). The three new tests are in `priceBooks.test.ts`.

1. **Import, save, read back and export.** A CSV with Pack size, Lead time and Delivery headings:
   - The suggested mapping is `{ stockCode: 0, description: 1, unit: 2, rate: 3, pack: 4, stock: 5, delivery: 6 }`.
   - The rows carry the full conditions, only the lead time, or nothing.
   - The text reads "not stated" where blank.
   - Saving and reading the library back keeps the conditions.
   - The revision CSV ends with the three columns, with "not stated" for blanks.
   - The priced worksheet CSV carries the rate's conditions on the line.
2. **A sheet without condition columns.** It gives exactly the old mapping, the old row and the old export header.
3. **Validation.** What is refused, and what is never guessed:
   - an empty object, a blank value, an unknown field and text over 200 characters are refused;
   - a condition mapped onto the rate column is refused;
   - an unrelated heading ("Notes") is not suggested;
   - a heading already taken by the description fallback ("Stock" as column 0) is not suggested again.

All 8 break-on-purpose mutations turn the tests red (`gates/mutations.json`).

### Browser runs

`browser/p05-conditions.mjs` writes `browser/p05.json`: PASS, 2 runs, 12 checks, 6 captures, 0 browser errors, source `293b06a10` with no uncommitted changes. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

The only step that does not use clicks and key presses is choosing the file, which goes through the file input. Every other step uses real clicks and key presses. The effective date is typed into the date field segment by segment, in this profile's day, month, year order.

1. Estimate > Import price sheet with `fixture/p05-synthetic-supplier.csv`. The fixture is three synthetic rates: a post with all three conditions, a rail with only "5 working days", and a screw with a pack and "Pickup only".
2. The three condition columns are suggested (columns 5, 6 and 7).
3. The preview shows:
   - "Pack: Bundle of 10 | Stock: In stock | Delivery: Included within 20 km";
   - "Pack: not stated | Stock: 5 working days | Delivery: not stated";
   - "Pack: Box of 500 | Stock: not stated | Delivery: Pickup only".
4. Review and save the book. The Library rate table shows the same three lines.
5. Use the post and rail rates for 12 ea and 30 ea. The priced worksheet cards show each line's conditions.
6. After a reload, the cards still show them.

**Captures** (`runs/*`). I inspected all six:
- the import preview with the new column;
- the library rate table;
- the two priced line cards.

At desktop width the library rate table's narrow columns wrap (for example "P-100" and "20.00" break across lines). This comes from the existing table layout, and the values are correct.

### Red runs

Both fail at both sizes, as expected:
- `browser/p05-red-conditions-not-read.json`: `priceBooks.ts` does not read the condition cells, so the preview shows "not stated" for every rate.
- `browser/p05-red-priced-line-hides-conditions.json`: the priced line card does not render the conditions line, so no conditions are found (`[]`).

Captures: `runs-red-*`.

### Gates

All green; see `gates/gates.txt`. Running proof-expiry shows the expected 9 expired rows.

## Limits

- **Free text.** Conditions are the supplier's own words. There is no structured pack quantity (the existing material-mapping "Supplier pack contents" stays the place for unit conversion), no lead-time arithmetic and no delivery cost.
- **Typed rates.** Rates the estimator types in carry no conditions, and their cards do not show the line.
- **Quote PDF.** The issued quote record and its PDF do not print conditions. They appear in the price book, on the priced worksheet and in both CSV exports.
- **Researched prices.** These still carry no basis, because research cannot run (P-08 is blocked with no search credential).
- **Merging.** This branch and `feature/pricing-p06-e06` change the same three files in different places. Whichever merges second may need a small manual join.

## OWNER-QUESTIONs (safe defaults applied)

- **Should the quote PDF print each line's supplier conditions?** Default: no. The customer quote is unchanged, and the conditions stay visible to the estimator.
- **Should a missing condition block pricing?** Default: no. It is shown as "not stated" and never treated as included.

## Proposed register wording

**P-05 stays partial.**

Proposed text: "Besides the tax basis, tax percentage, currency, decimals, effective date and supplier recorded per price book, each imported supplier rate can now carry pack size, stock or lead time, and delivery in the supplier's own words. Optional import columns for these are suggested only from their headings. A blank cell is shown as not stated, never as included. The conditions show in the import preview, in the library rate table, on each priced line and in the revision and priced worksheet CSV exports, and they survive a reload."

- Code: `a25bb3991`, `293b06a10`.
- Proof: `proof/growth/2026-10-29-p05-price-conditions/README.md`.
- Remaining: "Researched prices carry no basis because research cannot run (P-08). The quote PDF does not print conditions, and typed rates carry none."
