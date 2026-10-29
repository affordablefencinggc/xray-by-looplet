# Quote review: the line total is not shown as the quote total (2026-10-29, worker w-quality)

Branch `feature/pricing-quote-summary-total` in `C:\repos\xray-engine-w-quality`, from the E-15 head `b8a8938e1`, so it joins wave 12 with E-15. The chief asked for it after the E-15 delivery.

Code commits:
- `9259873e1`: the fix.
- `a017193c0`, `cb4c989e3`, `a3fd6e522`: the test completed (see the note in `gates/gates.txt`).

The evidence follows them.

- **Rows:** none of its own. It belongs with E-13 (quote approval and issue) and E-15 (preliminaries).
- **Expiries:** the same ten rows E-15 already expires: verified E-01, E-02, E-04, E-05, E-07, E-10, E-11, E-12, E-13 and ticked E-03. The change to `PriceBookPanel.tsx` expires no further row (`gates/gates.txt`).
- **No new test file.**
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The problem

In Estimate > Prepare a draft quote PDF > Review quote for issue, the quote summary under the line table read "AUD 1143.99 including AUD 104.00 tax (subtotal 1039.99)". With preliminaries of 534.64, the estimate breakdown below it totalled AUD 1732.09. The first figure is the measured lines only, but it reads as the quote total.

The summary hid its line totals only when escalations, adjustments or a sealed-total currency were set. It did not hide them for preliminaries, or for anything else that later changes the composed total.

## The fix

- **The comparison.** `estimateComposition.ts`: `lineTotalsAreTheEstimate(totals, composed)` compares the quote's line totals with the composed estimate by value, as currency and total for each group.
- **The review.** `PriceBookPanel.tsx`: the review shows the line totals only when they are the estimate total. Otherwise it hides them and says plainly: "These are the measured lines only. The total to approve is the estimate breakdown below."
- **Why by value.** Comparing values, not a list of settings, means preliminaries, escalation, conversion, an adjustment, or anything added to the composition later is caught.
- **Unchanged.** A currency with no reviewed conversion stays its own composed group, so its line total is still correct and still shown. The issued, sealed quote view is unchanged: it never showed the line totals.

## Evidence

### Unit test

`src/studio/pricing/preliminaries.test.ts` (`gates/unit.log`) gains one test, "quote review: the line totals are shown only when they are the estimate total". It covers:
- measured lines only (shown);
- with preliminaries (hidden);
- escalation, conversion and adjustments (hidden);
- two currencies kept separate (shown) and one left unconverted (shown);
- a tax-included preliminary that adds a group of its own (hidden);
- a preliminary in one of two currencies (hidden);
- the panel's rule and sentence.

**Fails today.** Against the E-15 head's code it fails (`gates/tests-before-fix-at-b8a8938e.log`).

**Mutations.** All 5 break-on-purpose mutations turn it red, each from a green baseline (`gates/mutations.json`).

### Browser runs

`browser/quote-review-total.mjs` writes `browser/review-total.json`: PASS, 2 runs, 4 checks, 4 captures, 0 browser errors, source `6f77f7535`. That commit only adds proof after `a3fd6e522`, so no source changed. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time and real clicks and keys.

1. **Measured lines only.** "Synthetic fence" 7 at 148.57 AUD, tax excluded 10%: the review shows "AUD 1143.99 including AUD 104.00 tax (subtotal 1039.99)" (a middle dot sits after the first amount), the breakdown total is 1143.99, and there is no note.
2. **With preliminaries.** Site establishment 500.00 and Scaffolding allowance 3.33% are added and the quote reviewed again: no line total, the note is shown, and the breakdown total is 1732.09.

**Captures** (`runs/*`). I inspected all four:
- `01-lines-only-total-shown.png`
- `02-preliminaries-lines-only-note.png`

At tablet the breakdown total is in view; at desktop it is below the fold, and the check reads it from the page.

### Red run

`browser/review-total-red-old-rule.json`: the old hide rule restored. At both sizes the review again shows "AUD 1143.99" with no note above a breakdown totalling 1732.09. I inspected the failure captures.

### Gates

See `gates/gates.txt`.

## Observed, not changed: the draft quote PDF

The unsealed draft quote PDF ("Download draft quote PDF") has the same problem in a document a customer could receive. For 7 x 148.57 AUD with a 500.00 preliminary, it prints "Total AUD 1143.99" and never mentions preliminaries (`gates/observed-draft-pdf.txt`). The issued, sealed quote PDF prints the composed breakdown and is correct.

Changing the draft PDF changes a golden-tested document, so it is left for the chief to decide. Two options:
- print the composed breakdown on the draft as on the sealed quote; or
- say on the draft that its total is the measured lines only.
