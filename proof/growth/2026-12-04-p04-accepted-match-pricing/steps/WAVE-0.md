# P-04 review before implementation

The chief's 11 November Part 2 order assigns P-04 to CX-D after P-02. This branch starts at `47316f22565b44795dffc05a797fedb88b27e9ac`. The 375-row register at line 362 marks variant and product matching partial and identifies the missing link from an accepted match to a priced line or order.

The existing procurement suite ran against this base on Node v24.19.0 and passed 16 of 16. Exact grade, size, finish and unit, refusal of incompatible goods, persisted match validation, separately approved alternatives, RFQs and purchase orders already have tests. The separate independent reproduction at `7e47cdbf7ecd5d41651e1f25fc2f492f129b9199` records East and West requests that both cite revision 1, source line 2, at AUD 12 per item. A generic 3-item line shows AUD 36.00 even after both accepted matches are removed. The supplier rate tuple cannot identify which request was priced.

The assigned action will select an accepted match by its ID and use the requested quantity and exact accepted catalogue revision. One requested item can be priced in full once by this action. Separate requests may share a supplier row. A live line and its restorable removal record must continue to identify their chosen match. Existing generic worksheet lines may carry no match. The separate P-13 alternative-approval operation and P-11/P-12 RFQ/offer/order flow keep their own identities and approval rules.

`who-lists.mjs` reported zero ticked or package pins on the new action, link checker, tests and this proof. The strict worksheet shape in `src/studio/pricing/priceBooks.ts` has 14 direct ticked rows and nine ticked package rows. `ProcurementSection.tsx` is listed by P-11. These files belong to the chief for any production seam. Only new files are claimed by `codex-p04-match-pricing`. The exact schema and revision-skip proposal will run against the existing code in memory.

## Predictions

- Removing persisted match identity must break the East/West round trip while an ordinary generic line still prices.
- Selecting the first accepted record for the shared supplier source must choose the wrong requested item when West is selected first.
- Removing the relation check must let a same-source sibling ID, altered quantity, or a different catalogue revision through the real library parser.
- A replacement catalogue revision with the same stock code must leave a linked line at its reviewed rate while an adjacent generic line can move.

The coordinator owns combined gates, receipt, plan/UI integration and registration. This step covers the local domain and the schema proposal.
