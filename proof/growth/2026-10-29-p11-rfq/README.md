# P-11 RFQ preparation and comparisons (2026-10-29, worker w-quality)

Branch `feature/procurement-p04-p13` in `C:\repos\xray-engine-w-quality`. It sits on top of P-13 (`a372b4a8a`).

Commits:
- `7fae2fb87`: the code.
- `1bc407bc2`: the tests.
- `138b271ee`: a layout fix.
- The evidence follows them.

P-11 touches only the procurement files, so it expires no verified row of its own. Nothing here edits the register. Jev review is pending, and this was proved in the development browser only.

## The boundary that was left

The P-11 row is a gap: "Request-for-quotation preparation and offer comparison are not implemented." Its acceptance reads: "Supplier offers compare matched scope and exclusions."

E-07 already compares supplier quotes for a single specification. P-11 adds a request across several items and a comparison line by line.

## What changed

**`procurement.ts`**

An RFQ holds:
- a reference, a currency and the tax basis asked for;
- a reply-by date, the suppliers asked, and who prepared it and when;
- lines that are a frozen copy of the chosen requested items (description, quantity, unit, grade, size, finish);
- the offers.

An offer holds:
- the supplier, the supplier's quote reference and when it was received;
- per line, a rate, what the supplier states about grade, size and finish, and a lead time;
- the exclusions the supplier states.

`compareRfqOffers` works out, for each offer:
- **Per line:** "matched" (priced, and the product meets the line's requirements, using the P-04 check), "differs" (priced but the product differs, with the reason) or "not-quoted" (a scope gap).
- **Amounts:** each line's amount, rate times quantity rounded half up to the cent with integer arithmetic, and the matched total.
- **Scope:** "n of N lines".

Only offers that match every line and state the same exclusions (ignoring case) are compared on price. The lowest of those is named. A partial or differing offer is never ranked, however cheap, and the comparison says why: "Supplier C covers 1 of 2 lines as asked, so it is not compared on price." When full-scope offers state different exclusions, no lowest offer is named, and the comparison says they are not like for like.

Checks on load:
- RFQ identities and references must be unique.
- A supplier may not be named twice in one RFQ.
- One offer per supplier per RFQ.
- No offer from a supplier who was not asked.
- No offer for an item the RFQ did not ask for.

**`procurementActions.ts`**
- `prepareRfq` refuses a reply-by date already past, and refuses an RFQ with no items.
- `addRfqOffer`: a blank rate means the line is not priced, never zero. A revised offer needs the old one removed first.
- Also `removeRfq`, `removeRfqOffer`, and `rfqText`, which gives the request as plain text to send.

**`RfqSection.tsx`** (new): the "Requests for quotation" section, shown under the requested items.
- **Prepare form:** reference, currency, prices asked, reply by, prepared by, suppliers (one per line), and "Ask for <item>" checkboxes.
- **Each RFQ card** has:
  - its request text;
  - an "Enter an offer" form that offers only the suppliers who have not yet replied, with a rate per line plus the supplier's grade, size and finish for that line's requirements, a lead time and exclusions;
  - the offer comparison table: supplier, scope, each line's status, amount and lead time, matched total and exclusions;
  - the verdict line and the warnings.

**`procurement.css`** (new): the request text wraps, and the item checkboxes keep their labels.

## Evidence

### Unit tests

All 12 pass (`gates/unit.log`). The four new P-11 tests:

1. **Frozen lines and the comparison.** The RFQ freezes its lines, upper-cases the currency, and gives the request text. Supplier A (48.00 and 12.50, excludes Delivery) and Supplier B (45.00 and 13.00, excludes "delivery ") are both full scope and like for like. Supplier C (post only, 40.00) covers 1 of 2 lines. The totals are 1,652.00, 1,600.00 and 960.00. B is lowest; the cheaper partial C is never ranked. Removing a requested item does not change the RFQ.
2. **Differences and exclusions.** A C350 post priced at 30.00 is "differs", with the grade reason, so A is lowest. When the full-scope offers state different exclusions, no lowest is named and the warning appears.
3. **Refusals and rounding.** An offer from a supplier not asked, a second offer from one supplier (any case), a stray line on load, a duplicate reference (any case), a past reply date and a supplier named twice are all refused. Amounts round half up: 0.375 gives 0.38.
4. **Blank rates and tampering.** A blank rate is a line not priced. A stored offer whose supplier was changed to one not asked is rejected on load.

All 14 break-on-purpose mutations turn the tests red (`gates/mutations.json`).

### Browser runs

`browser/p11-rfq.mjs` writes `browser/p11.json`: PASS, 2 runs, 14 checks, 6 captures, 0 browser errors, source `138b271ee`. It runs in headless Chromium at desktop 1280x800 and tablet 834x1112, with a fresh profile each time, using real clicks and key presses throughout.

1. Add the requested items "Fence post" (24 ea, C450, 65x65x2.5, Galvanised) and "Fence rail" (40 ea, 2.4 m, Galvanised).
2. Prepare RFQ-001 for Supplier A, B and C, reply by 2026-11-05. The date is typed segment by segment. The request text lists:
   - "1. Fence post: 24 ea. Grade C450, Size 65x65x2.5, Finish Galvanised."
   - "2. Fence rail: 40 ea. Size 2.4 m, Finish Galvanised."
3. Enter the three offers. The rows show A full scope at 165200 cents, B full scope at 160000 and C partial at 96000.
4. The verdict reads "Lowest like-for-like offer: Supplier B, AUD 1,600.00 (compared: Supplier A, Supplier B)." The warning reads "Supplier C covers 1 of 2 lines as asked, so it is not compared on price."
5. Check that the RFQ card fits its column and the page has no sideways overflow.
6. After a reload, the verdict is the same.

**Captures** (`runs/*`). I inspected all six:
- `01-rfq-request-text.png`;
- `02-offer-comparison.png`;
- `03-after-reload.png`.

The first green run showed the request text pushing the card past its column, so the page scrolled sideways. That was fixed in `138b271ee`, and a check was added for it. At desktop width the comparison table's narrow columns wrap ("Supplie r", "Rem ove"). The values are correct; the tablet shows them on one line.

### Red runs

Both fail at both sizes, as expected:
- `browser/p11-red-partial-offer-ranked.json`: `procurement.ts` lets partial offers into the price comparison. The like-for-like group breaks, and the verdict reads "No offers can be compared on price yet." instead of naming B.
- `browser/p11-red-scope-shown-as-full.json`: the section marks every offer as full scope, so C shows as full.

Captures: `runs-red-*`.

### Gates

See `gates/gates.txt`. The repo runner needs `procurement.test.ts` registered first, so it was run with the file added to its list.

## Limits

- **Sending.** The request is text to send. Nothing is emailed, and no PDF is made.
- **Offers are typed in.** Each offer is typed in by the estimator from the supplier's reply. Nothing is imported.
- **One currency, one unit.** All offers are in the RFQ's currency and per the RFQ's unit; there is no conversion.
- **No time limits.** Offer validity dates and late replies are not checked.
- **Desktop width.** At desktop width the comparison table's columns wrap.

## OWNER-QUESTIONs (safe defaults applied)

- **Should a cheaper partial offer be shown as "lowest for the lines it covers"?** Default: no. It is listed with its scope and named in a warning, but never ranked.
- **Should exclusions be compared as free text?** Default: yes, ignoring case and spaces only. Exclusions that read differently make offers not like for like, until the estimator records them the same way.

## Proposed register wording

**P-11: gap to partial.**

Proposed text: "A request for quotation is prepared from chosen requested items. It keeps a frozen copy of each line with its grade, size and finish, and gives the request as text to send. Each supplier's offer is entered line by line with what the supplier states, the lead time and the exclusions. The comparison shows each offer's matched scope line by line (matched, differs with the reason, or not priced) and its matched total. Only offers that match every line with the same exclusions are compared on price, and a partial or differing offer is never ranked. In the browser three offers to RFQ-001 give B lowest at 1,600.00 against A, with C named as covering 1 of 2 lines, and the comparison is kept after a reload."

- Code: `7fae2fb87`, `1bc407bc2`, `138b271ee`.
- Proof: `proof/growth/2026-10-29-p11-rfq/README.md`.
- Remaining: "Requests are not sent or exported as PDF. Offers are typed, in one currency and unit, with no validity dates."

## Re-run after exact cents (2026-10-29)

`browser/p11.json` and the green captures in `runs/*` were made again at `c947b53f5` on `feature/procurement-exact-cents` (from integration `0c23bdb0b`). That commit makes procurement amounts exact bigint cents (independent review 2026-10-29, finding 1); see `proof/growth/2026-10-29-procurement-exact-cents/README.md`. The result is PASS at both sizes, with 14 checks, 6 captures, 0 browser errors and no uncommitted source. Every amount and the verdict read as before: B lowest at 1,600.00. I inspected all six captures. The red runs in `runs-red-*` and `browser/p11-red-*.json` are from the original delivery and were not repeated.
