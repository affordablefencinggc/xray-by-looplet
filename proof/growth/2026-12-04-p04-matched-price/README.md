# P-04 linking an accepted product match to a priced line

The estimator accepted the same Grade A bracket for two distinct requested items. Each item specified 3 ea, size 40 mm and a zinc finish. Both accepted records survived reopening, pointed to book revision 1, source line 2, and had distinct match and request IDs. Accepting those matches created zero priced lines. [Execution record](baseline.json)

| Ordinary action on the synthetic project | Result after reopening |
| --- | --- |
| Preview or accept Grade B against the Grade A requirement | Refused with `Grade differs: requested A, offered B.` |
| Add the accepted source through the generic worksheet action | 3 x AUD 12 = AUD 36.00 |
| Independently choose the Grade B rate through the same generic action | 3 x AUD 7 = AUD 21.00 |
| Remove both accepted matches after pricing the Grade A row | One generic worksheet line remained, with its original six fields |

The generic priced line stored its ID, book ID, revision, source line, quantity and creation time. Either accepted request could have produced the same worksheet values. To carry the review forward, an explicit action from a specific accepted match needs to retain that match's identity on the priced line and reopen it with the same source. The separate Grade B choice was a deliberate generic pricing action. [Recorded line identities](baseline.json) / [Price book source](../../../src/studio/pricing/priceBooks.ts) / [Existing matching controls](../../../src/studio/pricing/ProcurementSection.tsx)

Run `node proof/growth/2026-12-04-p04-matched-price/baseline.mjs` from the checkout. It verifies that the three pricing modules it examines match the baseline, invokes the ordinary in-memory actions and round-trips each library through the production parser. The captured run exited 0 on Node 24.19.0. Its scope is the existing worksheet workflow. The October proof documents the earlier product-matching browser check. [Reproducer](baseline.mjs) / [Wave 0](WAVE-0.md) / [October proof](../2026-10-29-p04-product-matching/README.md)
