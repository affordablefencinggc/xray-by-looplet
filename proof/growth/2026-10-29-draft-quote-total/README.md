# Draft quote total: one total in the review, the draft and the sealed quote (2026-10-29, worker w-quality)

Branch `feature/pricing-draft-quote-total` in `C:\repos\xray-engine-w-quality`, from wave 12's code at `05937e5d9`. That base carries w-editor's rule over the totals in `quotePdf.ts`.

Code commits:
- `990601844`: the sealed PDF bytes pinned before any change.
- `67c62ef1e`: the change.
- `49113cf1f`, `f5fc21bdd`: the tests completed.

The evidence follows them.

- **Decision:** the chief's decision (a). The draft quote PDF prints the composed breakdown and the same total as the sealed quote, because a customer can receive the draft.
- **Rows:** none of its own. It belongs with E-13 and E-15.
- **Expiries:** see `gates/gates.txt`.
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The problem

With a 500.00 preliminary, "Download draft quote PDF" printed "Total AUD 1143.99", the measured lines only, and never mentioned preliminaries. The review and the sealed quote both said AUD 1732.09. The capture `runs-red-estimate-not-passed/*/01-draft-pdf-page-1.png` shows the old draft as a customer would have received it.

## The change

- **`quotePdf.ts`.**
  - `quoteDraftPdf(draft, estimate)` takes the composed estimate.
  - For a draft (not issued) it prints that estimate's breakdown, through the same lines as the sealed quote, under the heading "Estimate - draft, not yet approved": subtotals, preliminaries with each item, escalation, discount, contingency, margin, tax once, the rule and the Total, and the note for a currency left unconverted. The draft's line totals are no longer printed.
  - A sealed quote prints exactly as before, with its exclusions and approval.
  - A quote issued without a seal, and a draft printed without an estimate, keep their line totals.
- **`PriceBookPanel.tsx`.** The panel hands the draft PDF the composed estimate the review shows, `composeEstimate(library, sealCurrency || null)`. An issued quote prints its own record.

So the review, the draft PDF and the sealed quote PDF show one total.

## Evidence

### The sealed PDF is unchanged, byte for byte

Before any change, `990601844` pinned the SHA-256 of the bytes of three sealed quote PDFs made by `quotePdf.ts` at `05937e5d9`. They are in `src/studio/pricing/fixtures/sealed-quote-pdf-bytes.golden.json`:
- with conversion, escalation and adjustments;
- with preliminaries, including a percentage item and a converted item;
- two currencies kept separate.

The clock is frozen during rendering, because pdf-lib stamps the creation and modification dates; without that, two renders of the same quote differ. I checked that two frozen renders are identical.

The test "a sealed quote PDF is byte for byte the PDF made at 05937e5d9" passes at `05937e5d9` (`gates/tests-before-fix-at-05937e5d.log`) and at the head (`gates/unit.log`).

### The golden draft text was updated on purpose

`src/studio/pricing/fixtures/unsealed-quote-pdf-text.golden.json`, the test "an unsealed quote keeps today's PDF text exactly":
- **Draft entry.** Its totals block "Subtotal (plus tax 10%) AUD 55.50 Tax AUD 5.55 Total AUD 61.05" became "Estimate - draft, not yet approved Subtotal AUD 55.50 Tax 10% (once, on the final net) AUD +5.55 Total AUD 61.05". The total is the same; the breakdown replaces the line totals.
- **Issued entry.** Unchanged: an unsealed issued quote keeps its line totals.
- **How.** The edit replaced exactly that text in the raw file, so the file's other bytes, including its escapes, are unchanged.

The test now prints the draft with its composed estimate, as the app does.

### Unit tests

`src/studio/pricing/quoteSeal.test.ts` (`gates/unit.log`) gains 4 tests and changes 1:
1. **The sealed bytes**, as above.
2. **The draft prints the composed breakdown.** Every row, preliminary items included, and "Total AUD 2156.18" equal to the review's total; no line totals and no "Approved estimate". The sealed quote of the same library has the same total. A draft with a currency left unconverted prints the note that says so.
3. **The draft bytes.** A draft printed with its estimate is pinned byte for byte as made at `67c62ef1e`, so its layout, including the rule over the totals, cannot move unnoticed.
4. **The panel** hands the review's composed estimate to the draft PDF.
5. **Changed: the unsealed golden**, as above.

**Fails today.** Against the `05937e5d9` sources, 4 of the 14 tests fail and the sealed-bytes test passes (`gates/tests-before-fix-at-05937e5d.log`).

**Mutations.** All 7 break-on-purpose mutations turn the tests red (`gates/mutations.json`), each from a green baseline:
- the draft ignoring its estimate, or being headed as approved;
- its rule sitting where the line totals' rule did;
- its line totals printed as well;
- its unconverted note dropped;
- the sealed heading changed;
- the panel not handing the estimate over.

### Browser runs

`browser/draft-quote-total.mjs` writes `browser/draft-total.json`: PASS, 2 runs, 6 checks, 4 captures, 0 browser errors. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time and real clicks and keys.

1. **Setup.** "Synthetic fence", 7 at 148.57 AUD, tax excluded 10%, with preliminaries Site establishment 500.00 and Scaffolding allowance 3.33%.
2. **The review.** Review quote for issue totals AUD 1732.09.
3. **The draft PDF.** "Download draft quote PDF", read back with pdfjs:
   - "Estimate - draft, not yet approved";
   - Preliminaries AUD 534.64 with both items;
   - Tax AUD +157.46 and Total AUD 1732.09;
   - no "Subtotal (" line totals, no 1143.99, no "Approved estimate".

   Page 1 is drawn with pdf.js in a page of the same origin and captured.
4. **The issued PDF.** Marked as issued, then "Download issued quote PDF": "Approved estimate - Rev A" and the same Total AUD 1732.09, captured the same way.

**Captures** (`runs/*`). I inspected all four:
- `01-draft-pdf-page-1.png`
- `02-issued-pdf-page-1.png`

### Red run

`browser/draft-total-red-estimate-not-passed.json`: the panel does not hand the estimate to the draft PDF. It fails at both sizes. Its captures `runs-red-estimate-not-passed/*/01-draft-pdf-page-1.png` show the old draft: "Subtotal (plus tax 10%) AUD 1039.99, Tax AUD 104.00, Total AUD 1143.99", with no preliminaries.

### Gates

See `gates/gates.txt`.

## Merge resolution checked

The chief asked me to confirm his resolution at the sealed breakdown loop in `quotePdf.ts` (wave 12). It reads right:
- the E-15 item rows keep their 12 pt indent and their own currency;
- w-editor's `y -= 4` and the rule at `ruleOver(11)` over the Total are in place.

This change keeps that loop as it was and only feeds it from either the seal or the draft's estimate. The sealed bytes test shows the merged rendering is unchanged.

## Limits

- **Handover files.** The draft's handover JSON and lines CSV still list the lines and their totals; only the PDF prints the composed estimate.
- **Currency.** A draft printed for a target currency uses the currency chosen in the review ("Show the sealed total in"), as the review does.
