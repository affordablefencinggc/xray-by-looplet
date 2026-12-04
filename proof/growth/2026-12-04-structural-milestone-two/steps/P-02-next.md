# Next assigned row, P-02 supplier and regional filters

The 11 November work order in the coordination file assigns P-02, P-04 and P-05 after the structural rows. All three are currently partial. The next concrete change is to expose the location field in supplier research and apply the chosen supplier to the returned candidate links.

In a local test, the request specified Australia, Brisbane and `supplier-a.example`. The injected fetcher verified the provider request's location and domain restriction, then returned two synthetic public catalogue links from suppliers A and B. The production result retained both. Its normal summary retained the requested supplier, location and finish time. The component currently offers country and supplier fields. [Research controls](../../../../src/studio/pricing/PricingResearchPanel.tsx) / [Candidate processing](../../../../src/lib/pricingResearch.server.ts) / [Displayed summary](../../../../src/studio/pricing/pricingResearch.ts)

The four existing suites passed 54/54 using `node --test src/studio/pricing/pricingResearch.test.ts src/lib/pricingResearch.server.test.ts src/studio/pricing/procurement.test.ts src/studio/pricing/priceBooks.test.ts`. The injected response used local synthetic data and zero network requests.

P-04 can carry the accepted grade, size, finish and unit match into the priced line. P-05 can retain explicitly sourced supplier terms and unknowns when an estimator types a rate. Customer-quote printing remains an owner decision recorded in the earlier P-05 proof. [Price book](../../../../src/studio/pricing/priceBooks.ts) / [Price-condition proof](../../2026-10-29-p05-price-conditions/README.md)
