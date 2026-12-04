# P-02 supplier and regional filters

The register requires results to show the selected country, supplier and search timestamp. The normal Estimate workspace includes the Supplier product research form in Project price books. This slice adds its optional location field and keeps the submitted country, location and supplier visible when the editable form changes. The result shows the returned location, supplier and finish time. [Executed checks](steps/P-02.md) / [Register proposal](REGISTER-TEXT.md).

## Decisions taken

Use the existing contract's 120-character location limit. Keep internal spaces and punctuation, trim surrounding whitespace and omit an empty location on the wire. Reuse the selected country and include-only supplier control. A retry captures the current field values. A completed reply must echo the request's identity and filters to be displayed. A native labelled input uses the existing responsive form grid.

## Self-walk

The focused cases exercised an omitted location and supplier, whitespace, mixed-case supplier, 120 and 121 characters, punctuation, empty query, invalid supplier, edits to every filter, new retry inputs and an old or mismatched reply. Mutations that dropped the location or ignored a changed location failed at the predicted assertions. [Inputs and results](steps/P-02.md).

The coordinator owns browser interaction and the desktop, phone and tablet inspection. This row package contains no screenshots. Duplicate paste, browser reload and undo were outside the local checks. Search is transient. Live supplier results and the provider's geographic relevance remain unmeasured.

Pin: Code commit 5b214bea9b77194f08aca1d94f09383240298193. Code: src/studio/pricing/PricingResearchPanel.tsx; src/studio/pricing/pricingResearch.css; src/studio/procurement/supplierResearchFilters.ts; src/studio/procurement/supplierResearchFilters.test.ts. Re-proof: proof/growth/2026-12-04-p02-location-ui/README.md
