# P-02 supplier search form review

Base `27d318a32b291725326c0200c417ef31f90eaf33`. The November 11 chief order assigns P-02 to CX-D. The partial register row asks the result to show country, supplier and search time. It also records a missing location field and an outstanding live result.

`PriceBookPanel.tsx` mounts the existing `PricingResearchPanel.tsx`. Its request and result contracts already support optional trimmed location up to 120 characters. The server passes it on and echoes it on success. The form has country, supplier and limit controls but sends no location. Its running notice reads the editable country and query, so changing them can describe a different request. Its result summary already reads the response's filters and finish time. Searches are user initiated.

`node --experimental-strip-types --test src/studio/pricing/pricingResearch.test.ts` passed 7/7 on the base. The existing location validator accepted 120 characters and rejected 121. `node scripts/who-lists.mjs` found no ticked or package dependants for the claimed panel, stylesheet and new procurement paths. Only unticked P-08 names the panel; its acceptance is outside this change. The shared board reported the paths free before the UI claim.

## Predictions

1. The new focused test will fail to import the request builder on the base. A trimmed nonblank location should appear once in the POST body; blank location and supplier should have no corresponding JSON fields.
2. A changed query, location, country, supplier or limit should distinguish editable fields from the submitted request. Case-insensitive host and surrounding whitespace alone should represent the same search. A completed response must match the submitted request ID and echoed filter scope.
3. Removing location from the request builder should fail the positive regional fixture. Ignoring location when comparing filters should fail the location-only change fixture. Both controls will run against the same test suite; the source will be restored before delivery.

All local checks use invented input. The coordinator owns the real panel's synthetic interaction and three-viewport inspection. No provider call or screenshot is part of this review.
