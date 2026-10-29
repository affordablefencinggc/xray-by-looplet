# Procurement amounts exact to the cent (2026-10-29, worker w-quality)

Branch `feature/procurement-exact-cents` in `C:\repos\xray-engine-w-quality`, from integration `0c23bdb0b`. Code and test commit `c947b53f5`; evidence after it.

- Rows: P-11 and P-12 (requests for quotation, purchase orders). Their wording does not change. Their journeys were re-run at both sizes (see "Re-runs").
- Expiries: see `gates/gates.txt`.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The defect

Codex A's independent review (`C:\repos\xray-coordination\review-2026-10-29\codex-t2.md`, finding 1, medium) found it at `src/studio/pricing/procurement.ts:121`.

`lineAmountMinor` multiplied rate by quantity and rounded half up exactly in `BigInt`, then returned the cents as a `Number`. The inputs allow:
- a rate of up to 9 whole digits and 6 decimals;
- a quantity of up to 10 whole digits.

So a valid line can reach about 10^21 cents, but a `Number` holds every whole cent only up to 2^53 - 1 (about 9 x 10^15).

What the code at `0c23bdb0b` gave (`gates/before-fix-at-0c23bdb0.txt`, run against the unchanged module):

| | Before | Exact |
|---|---|---|
| Line: 999999999.99 x 90073 | 9007299999909928 | 9007299999909927 |
| RFQ total, B (Sundry 0.05) | 9007299999909932 | 9007299999909932 |
| RFQ total, A (Sundry 0.03) | 9007299999909932 | 9007299999909930 |
| Lowest offer | Supplier B | Supplier A (two cents cheaper) |
| Order total from A's offer | 9007299999909932 | 9007299999909930 |

So the line was a cent high and the total two cents high. Because both offer totals rounded to the same `Number`, the comparison named the dearer offer, entered first, lowest.

## The fix

`src/studio/pricing/procurement.ts`:
- `lineAmountMinor` returns `bigint` cents and never makes a `Number`.
- An offer's matched total (`RfqOfferResult.matchedTotalMinor`), a line's amount (`RfqLineResult.amountMinor`), the lowest offer's total and `orderTotalMinor` are all `bigint`, summed and compared as `bigint`.
- A new `formatMinor(minor, grouped = true)` writes cents as money text exactly, for example `90,072,999,999,099.30`. It groups the whole part with the same `en-AU` grouping the screens used, and gives `1600.00` without grouping for the order text.

Screens and text:
- `RfqSection.tsx` and `PurchaseOrderSection.tsx` use `formatMinor` in place of their own `Number` formatters, and write the `data-matched-total` and `data-order-total` attributes from the `bigint`.
- `procurementActions.ts` uses `formatMinor(minor, false)` for the order text, which is ungrouped as before.

The input bounds and stored data do not change. Amounts are worked out, never stored, so no saved project changes. Small amounts read exactly as before.

## Evidence

### Unit tests

`src/studio/pricing/procurement.test.ts` (`gates/unit.log`) has a new test, "amounts are exact integer cents beyond Number's safe range". It covers:
- the review's line, `9007299999909927n`;
- a two-line RFQ with offers B (Sundry 0.05), entered first, and A (Sundry 0.03): the totals are `...932n` and `...930n`, and A is lowest;
- an order total of `...930n`;
- `formatMinor` on the large value with and without grouping, and on 5, 160000 and 0 cents.

It fails at `0c23bdb0b`: `formatMinor` does not exist there, and the values in the table above are what that code gives.

Existing tests changed by design, from numbers to `bigint` with the same values:
- `38n` and `3086n` for half-up rounding;
- `165200n`, `160000n`, `96000n` and `72000n` for the offer comparison;
- `160000n` for the order total.

All 6 break-on-purpose mutations turn the tests red (`gates/mutations.json`). Among them: the line amount passed through a `Number` again, either total summed as `Number`s, half-up rounding dropped, cents not padded, and grouping ignored.

### Browser runs

`browser/exact-cents.mjs` writes `browser/exact-cents.json`: PASS, 2 runs, 12 checks, 4 captures, 0 browser errors, source `c947b53f5` with no uncommitted changes. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time.

With real clicks and key presses:
1. Add the requested items Bulk item (90073 ea) and Sundry (1 ea).
2. Prepare RFQ-BIG to Supplier B and Supplier A.
3. Enter B's offer (999999999.99 and 0.05), then A's (999999999.99 and 0.03).

The comparison then reads:
- B `9007299999909932` (90,072,999,999,099.32);
- A `9007299999909930` (90,072,999,999,099.30);
- A's Bulk item cell "Matched | 90,072,999,999,099.27";
- the verdict "Lowest like-for-like offer: Supplier A, AUD 90,072,999,999,099.30 (compared: Supplier B, Supplier A)."

A draft order PO-BIG from A's offer shows Bulk item 90,072,999,999,099.27, Sundry 0.03, and a total of 90,072,999,999,099.30 (`data-order-total` `9007299999909930`). After a reload the verdict and the total are the same.

**Captures:** `runs/*/01-offers-to-the-cent.png` and `02-order-to-the-cent.png`. I inspected all four.

### Red runs

Both fail at both sizes, as expected. I inspected their failure captures.
- `browser/exact-cents-red-line-through-number.json`: the line amount goes through a `Number` again. The Bulk item cells read ...099.28 and the totals ...099.33 and ...099.31.
- `browser/exact-cents-red-total-through-number.json`: the offer totals are summed as `Number`s. Both totals read ...099.32 and the verdict names Supplier B lowest, which is the review's defect, seen on screen.

### Re-runs

The P-11 and P-12 journeys, unchanged, were run again at `c947b53f5` at both sizes:
- `proof/growth/2026-10-29-p11-rfq/browser/p11.json`: PASS, 14 checks, 6 captures.
- `proof/growth/2026-10-29-p12-purchase-orders/browser/p12.json`: PASS, 18 checks, 8 captures.

Every amount reads as before (1,652.00, 1,600.00 and 960.00; orders 1,600.00 and 1,470.00; order text AUD 1080.00, 390.00 and 1470.00). I inspected all 14 captures. Each package's README has a short re-run note.

### Gates

See `gates/gates.txt`.

## Limits

- **Procurement only.** Only procurement amounts were changed. The review did not name other money paths, and they were not audited here. Several already compute in `BigInt` and convert at the end; whether their bounds stay below 2^53 cents was not checked.
- **One currency.** The money text uses `en-AU` grouping and two decimal places, as the screens did; currencies with other minor units are not handled here, as before.
