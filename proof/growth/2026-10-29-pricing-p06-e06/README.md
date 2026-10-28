# P-06 quoted-only prices and E-06 removing a whole price book (2026-10-29, worker w-quality)

Branch `feature/pricing-p06-e06` in `C:\repos\xray-engine-w-quality`, branched from integration 3c9f2d91. The P-06 code is commit `eb1446fd2` and the E-06 code is commit `2f91fa015`; the evidence is committed after them.

This follows the chief's option (b). The branch changes `priceBooks.ts` with two small optional additions, and it also changes `PriceBookPanel.tsx`, so some verified rows expire. The chief re-pins them at merge; the list is in `gates/gates.txt`.

Not claimed: no register edit was made, Jev review is still pending, and this was run in the development browser only.

## P-06 Missing and quoted-only prices

The gap that was left: "there is no quoted-only state distinct from unavailable."

- **`priceBooks.ts`**: a no-rate record can now carry one optional field, `kind: "quoted-only"`. When the field is absent, the record means no price. Existing records keep their meaning, and a plain no-rate record is written exactly as before.
- **`bomPricing.ts`**:
  - `setBomNoRate(..., kind)` takes the kind.
  - The coverage has a new status `quoted-only`, alongside `priced`, `no-rate` and `unreviewed`.
  - Like any no-rate decision, a quoted-only decision is reviewed again after the material register is rebuilt.
- **`quoteRecord.ts`**: an issued quote's material coverage accepts the new status.
- **`quotePdf.ts`**: the quote PDF lists a quoted-only line as "Price on supplier quote, not included: <reason>". A line with no price still reads "No rate: <reason>".
- **`PriceBookPanel.tsx`**:
  - In Price from material register, each unpriced material has a "Why not priced" choice: "No price" or "Price only on a supplier quote".
  - The summary counts the two separately.
- **Totals**: a quoted-only material adds no line and no amount. An unknown price stays unknown and is never counted as zero.

## E-06 Apply and remove a price book

The gap that was left: "there is no path that removes a whole price book from measured quantities."

- **`priceBooks.ts`**:
  - The worksheet line schema was moved into its own definition (`worksheetLineSchema`) without change.
  - A new optional `lastRemoval` field records each removed line exactly, with its position, so the removal can be undone.
  - Existing records keep their meaning.
- **`priceBookApply.ts`** has three new functions:
  - `planPriceBookRemoval` builds the preview. It lists every line priced from the chosen book and the lines the estimator chose to keep. Lines priced from the material register are skipped, the same way an apply skips them.
  - `applyPriceBookRemoval` carries out the removal. It refuses a preview that is out of date, and it refuses when there is nothing to remove.
  - `undoPriceBookRemoval` puts the same lines back in their original places. It refuses when a removed line is already back.
- **`RemovePriceBookSection.tsx`** (new file) is shown from `ApplyRevisionSection.tsx` whether or not an apply is available. E-06 itself made no change to `PriceBookPanel.tsx`.

## Evidence

### Unit tests

All 18 pass (`gates/unit.log`).

- **`bomPricing.test.ts`** has one new P-06 test. It checks that:
  - the statuses stay separate;
  - no priced line is created;
  - a plain record is unchanged;
  - the decision is reviewed again after a rebuild;
  - an unknown kind is refused;
  - the coverage carries through to the quote draft;
  - the quote PDF text, read back with pdfjs, has the right wording.
- **`priceBookApply.test.ts`** has four new E-06 tests. They cover:
  - preview, removal and undo, compared byte for byte, with the original order restored;
  - undo surviving a save and reload through the persistence layer;
  - the refusals;
  - where the new code is used in the source.
- All 10 break-on-purpose mutations turn the tests red (`gates/mutations.json`).

### Browser runs

Headless Chromium, real clicks and key presses, desktop 1280x800 and tablet 834x1112, a fresh profile for each run.

**`browser/p06-quoted-only.mjs` writes `browser/p06.json`: PASS, 8 checks.**

1. A synthetic material register is committed in the page from the public BOM contract fixture `engine/fixtures/bom-contract/colorbond.*`, the same way the E-05 proof does it.
2. CB-SHEET is saved as "Price only on a supplier quote" with a reason. CB-POST-END is saved as "No price" with a reason.
3. The summary reads "0 priced | 1 with a no-rate reason | 1 priced only on a supplier quote | 9 need review".
4. The stored records are `["CB-SHEET","quoted-only",...]` and `["CB-POST-END",null,...]`.
5. After saving, the row still shows its choice.

**`browser/e06-remove-book.mjs` writes `browser/e06.json`: PASS, 14 checks.**

1. Three lines are added with typed rates: Synthetic post (quantity 3), Synthetic rail (quantity 4) and Synthetic post (quantity 5).
2. Preview removal for the post book reads "2 will be removed | 0 kept by you | 0 kept (material register)".
3. Keeping the quantity-5 line changes it to "1 will be removed | 1 kept by you".
4. Remove 1 line leaves the rail and the kept post, in their order.
5. After a reload the page still shows "Last removal: Typed rate: Synthetic post (each), 1 line." with Undo last removal.
6. Undo puts the removed line back first, where it was.

**Captures.** I read all 8 captures in `runs/*`. On the desktop, the narrow rate column cuts the "Why not priced" choice short ("Price onl..."), which comes from the existing table layout. The stored value is right, and the tablet capture shows the choice in full.

### Red runs

Both runs fail at both sizes on a build that was broken on purpose, as expected.

- **`browser/p06-red-reported-as-no-rate.json`**: the broken build stores quoted-only as plain no-rate. The summary shows "2 with a no-rate reason | 0 priced only on a supplier quote".
- **`browser/e06-red-undo-appends.json`**: the broken build appends restored lines at the end. Undo gives the order rail, post 5, post 3.

Captures: `runs-red-reported-as-no-rate/*` and `runs-red-undo-appends/*`.

### Gates and expired rows

All gates are green. They are listed in `gates/gates.txt`, which also gives the 9 verified rows this branch expires: E-01 E-02 E-04 E-05 E-07 E-10 E-11 E-12 E-13. It also notes that E-03 and T-13 name `priceBooks.ts` but are not flagged by proof-expiry.

## Limits

**P-06**
- Quoted-only applies to materials from the material register, which is where an unknown price is recorded today. A typed or imported rate cannot be marked quoted-only, because a rate row always has a number.
- In the browser proof the material register exists only in memory and does not survive a reload, the same as in E-05. The quote PDF wording is therefore proved by the unit test, not in the browser.
- On the desktop the choice text is cut short in the narrow rate column.

**E-06**
- Only the last removal can be undone, just as only the last apply can be.
- Removing a book takes its lines out of the worksheet but leaves the book in the library; the book is not archived.

## OWNER-QUESTIONs (safe defaults applied)

- **Should a quoted-only material show a placeholder amount on the quote?** Default applied: no. It adds nothing to the total and is listed as not included, so an unknown price is never shown as zero.
- **Should removing a price book also archive the book?** Default applied: no. The book stays in the library and only its lines leave the worksheet.

## Proposed register wording

**P-06 stays partial.**
- Wording: "A material whose price the supplier gives only on a written quote can be recorded as quoted-only, separate from no price. It adds no amount, it is counted separately in Price from material register, it keeps its own status in the issued quote record, and the quote PDF prints it as 'Price on supplier quote, not included'."
- Code: `eb1446fd2`.
- Still missing: "Rates typed or imported always carry a number, so only register materials can be quoted-only."

**E-06 stays partial.**
- Wording: "A whole price book can be removed from the priced lines. The preview lists every line from the book, the estimator can keep any line, lines priced from the material register stay, and the last removal can be undone exactly, also after a reload."
- Code: `2f91fa015`.
- Still missing: whatever the row's existing remaining text says about material-register lines and manual overrides.

**Proof for both rows:** `proof/growth/2026-10-29-pricing-p06-e06/README.md`.
