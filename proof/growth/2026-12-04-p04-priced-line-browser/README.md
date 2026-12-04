# P-04 price one identified accepted match

East bracket and West bracket have separate request and acceptance records. Both use the same catalogue revision, row, unit, quantity and price. This browser proof inspects their identities in the ordinary Estimate workspace after East has been priced. [Executed checks and captures](steps/P-04.md) / [Local register proposal](REGISTER-TEXT.md).

## Decisions taken

Seed an isolated project before the read-only session using the actual accepted-match action, serialized price-book library and project-specific storage key. The form's other actions retain their normal behavior. The only action exercised in the match section during the audit is selecting West to preview it. A disabled component is inspected separately.

## Self-walk

Each fresh normal desktop, phone and tablet project opened a revision-6 library containing one East receipt. West alone remained available. After a page reload, the stored East receipt reopened and the transient selection was blank again. Selecting West exposed its requirements, source, tax basis and amount. Local storage was checked for writes and compared byte for byte. The [diagnostics](steps/diagnostics.md) retain the first-run startup issue and the original paired-phone heading overlap.

The shared price-book schema and revision logic require the chief's two-file proposal. The browser loaded that exact patch in memory. The unpatched strict schema, a user pressing the save button, live supplier prices, purchase order issue and native devices are outside these captures.

Pin: Code commit 2d8d39a4ea524af1da9b4404b4e93ee4a75075d6. Code: src/studio/procurement/acceptedMatchPricing.ts; src/studio/procurement/acceptedMatchPriceLink.ts; src/studio/procurement/AcceptedMatchPriceSection.tsx; src/studio/pricing/PurchaseOrderSection.tsx; proof/growth/2026-12-04-p04-accepted-match-pricing/chief-worksheet.patch; proof/growth/2026-12-04-p04-priced-line-browser/browser.mjs. Re-proof: proof/growth/2026-12-04-p04-priced-line-browser/README.md
