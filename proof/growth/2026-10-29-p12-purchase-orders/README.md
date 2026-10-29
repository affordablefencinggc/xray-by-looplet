# P-12 Purchase orders and approvals (2026-10-29, worker w-quality)

Branch `feature/procurement-p04-p13` in `C:\repos\xray-engine-w-quality`. Code and tests are in commit `14edad08b`, and the evidence follows it. It sits on top of P-11 (`71d85ca75`).

- P-12 touches only the procurement files, so it expires no verified row of its own.
- Nothing here edits the register.
- Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The P-12 row is a gap: "Purchase orders and approvals are not implemented." Its acceptance reads: "Only approved quantities/rates enter issued orders."

## What changed

**`procurement.ts`**

A purchase order holds:
- its number, the RFQ and offer it orders from, and the supplier;
- its lines: item, description, quantity, unit and rate;
- who created it, and when;
- an optional `approval`: who, when, and a copy of the exact lines approved;
- an optional `issue`: who and when.

An order line is valid only when all of these hold:
- it is a line the offer priced, and the offered product meets the request (the P-04 check), so a differing product cannot be ordered;
- its rate is exactly the offered rate;
- its description and unit are the request's;
- its quantity is no more than the quantity asked, less what other approved or issued orders against the same RFQ commit.

Checks on load:
- order identities and numbers are unique;
- the order's supplier is the offer's;
- approved and issued orders are held to the quantity limit (a draft may ask for more, and is held to it when approved);
- an approval must cover exactly the current lines;
- an issued order must have an approval.

**`procurementActions.ts`**
- `createPurchaseOrder`: lines take the offer's rate, and the request's description and unit. Only the quantity is chosen.
- `setPurchaseOrderQuantities`: works on drafts only. It withdraws any approval, because the approval no longer covers the lines.
- `approvePurchaseOrder`: needs an approver, and re-checks every line.
- `issuePurchaseOrder`: refuses with "Approve PO-001 before issuing it. Only approved quantities and rates are issued." unless the approval covers the current lines.
- An issued order cannot be changed or removed.
- `purchaseOrderText` gives the issued order as text.

**`PurchaseOrderSection.tsx`** (new): the "Purchase orders" section, under the requests for quotation.
- **Create form:** order number, "Order from offer", and "Order created by". There is one quantity per matched line, labelled with the rate and what is still to order.
- **Order cards:**
  - a lines table with the total;
  - "Change quantities" while not issued;
  - "Approve order";
  - "Issue order", disabled until the order is approved, with a note saying why;
  - after issue: the approval and issue lines, and the order text. Edit and remove controls are gone.

## Evidence

### Unit tests

All 15 pass (`gates/unit.log`). The three new P-12 tests:

1. **Create, approve, issue.** An order from Supplier B takes the offered rates 45 and 13, with total 1,600.00. Issuing before approval is refused. After approval and issue it survives a save and reload, and the approval keeps the exact lines. The order text reads "1. Fence post: 24 ea at 45 = AUD 1080.00 ... Total AUD 1600.00". An issued order cannot be changed or removed.
2. **Withdrawn approval and tampering.** Changing a quantity withdraws the approval, and issuing then refuses. A stored order is rejected on load in each of these cases:
   - its quantity was edited after approval: "the approval does not cover the order's current lines";
   - its rate was changed: "the order rate 40 is not the offered rate 45";
   - it was issued without an approval.
3. **Quantity limits and other refusals.**
   - 25 posts against 24 asked is refused.
   - After an approved order for 20 posts, a second order for 5 is refused ("more than the 4 ea still to order"), and one for 4 is accepted at A's rate of 48.
   - Two drafts may each ask for 24, but only the first can be approved.
   - Supplier C's C350 post cannot be ordered.
   - A duplicate number (any case) is refused, and so is a blank approver.
   - Removing the offer an order uses is refused.

All 14 break-on-purpose mutations turn the tests red (`gates/mutations.json`).

### Browser runs

`browser/p12-orders.mjs` writes `browser/p12.json`: PASS, 2 runs, 18 checks, 8 captures, 0 browser errors, source `14edad08b`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time, using real clicks and key presses throughout.

The setup is the same as P-11: the two requested items, RFQ-001, and offers from A and B (setup capture `00-*`).

1. **Over-ordering.** PO-001 from B's offer with 24 posts and 50 rails is refused with "Fence rail: 50 ea is more than the 40 ea still to order of the 40 asked." and no order is created.
2. **The draft.** With 40 rails, the draft is at the offered rates, total 160000 cents. Issue order is disabled, with "Approve this order before issuing it. Only approved quantities and rates are issued."
3. **Approval withdrawn.** The order is approved by "Project manager". Changing the rails to 30 puts it back to Draft, removes the approval line, and makes the total 147000 cents.
4. **Issue.** Approved again and issued by "Buyer", the status is issued. Change quantities and Remove order are gone. The order text has "2. Fence rail: 30 ea at 13 = AUD 390.00", "Total AUD 1470.00" and "approved by Project manager".
5. **After a reload,** PO-001 is still issued, at 147000 cents.

**Captures** (`runs/*`). I inspected all eight:
- `00-setup-rfq-request-text.png`;
- `01-over-quantity-refused.png`;
- `02-draft-cannot-issue.png`;
- `03-issued-order.png`.

### Red runs

Both fail at both sizes, as expected:
- `browser/p12-red-change-keeps-approval.json`: `procurementActions.ts` keeps the approval when a quantity changes. The library's load check refuses the change, so the order stays approved at 160000.
- `browser/p12-red-issue-enabled-without-approval.json`: the section enables Issue order on a draft.

Captures: `runs-red-*`.

### Gates

See `gates/gates.txt`. The repo runner needs `procurement.test.ts` registered first, so it was run with the file added to its list.

## Limits

- **Orders come from RFQ offers only.** A product matched straight from a price book, or an approved alternative under P-13, cannot be ordered yet.
- **No delivery details.** There are no delivery addresses, dates, receipts or invoice matching. Orders are not sent or exported as PDF.
- **No approval limits.** The approver can be anyone named, including the creator (see the owner question below).

## OWNER-QUESTIONs (safe defaults applied)

- **Must the approver be someone other than the person who created the order?** Default: not enforced, and both names are recorded. A one-person business can still order.
- **Should a draft be allowed to ask for more than is left?** Default: yes. It is held to the limit when it is approved, so two drafts can be prepared but only what was asked can be approved.

## Proposed register wording

**P-12: gap to partial.**

Proposed text: "A purchase order is made from a supplier's offer. Each line takes the offered rate and the request's description and unit, and only lines whose product meets the request can be ordered. A quantity can never exceed what was asked less what other approved orders commit. An order is issued only when a named approval covers its exact current lines. Changing a quantity withdraws the approval, and an issued order cannot be changed or removed. Stored orders are re-checked on load. In the browser 50 rails against 40 asked is refused, a draft cannot be issued, a changed quantity withdraws the approval, and the re-approved order is issued at 1,470.00 and stays issued after a reload."

- Code: `14edad08b`.
- Proof: `proof/growth/2026-10-29-p12-purchase-orders/README.md`.
- Remaining: "Orders come only from RFQ offers. There are no delivery details, receipts, invoice matching, sending or PDF, and no approval limits."

## Re-run after exact cents (2026-10-29)

`browser/p12.json` and the green captures in `runs/*` were made again at `c947b53f5` on `feature/procurement-exact-cents` (from integration `0c23bdb0b`). That commit makes order amounts exact bigint cents (independent review 2026-10-29, finding 1); see `proof/growth/2026-10-29-procurement-exact-cents/README.md`. The result is PASS at both sizes, with 18 checks, 8 captures, 0 browser errors and no uncommitted source. The totals read as before (1,600.00 draft, 1,470.00 issued), and so does the order text (AUD 1080.00, 390.00, 1470.00). I inspected all eight captures. The red runs are from the original delivery and were not repeated.
