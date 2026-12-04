# P-02 older supplier service compatibility

The Estimate result card uses the submitted supplier scope when an older service echoes the correct filters but returns an unrelated link. The card reports how many returned links were outside the supplier filter. A response containing only those links shows "No matching supplier links remain for this search." The [step record](steps/P-02.md) contains the exact runs and limits. See also the [original optional-location slice](../2026-12-04-p02-location-ui/README.md).

## Decisions taken

Reuse the server proposal's existing candidate selector after result-schema, request identity and filter checks. Count all out-of-scope links on the received page, retain eligible original entries in provider order, and retain the original reported usage, finish time and warning. The service may already have limited its response. Only the links it actually returned can be assessed.

## Self-walk

Synthetic fixtures covered a competitor-only page, mixed results, domain suffix lookalikes, exclusion, unchanged unrestricted and empty results, a one-link bound, a changed location after retry and an outdated request ID. The presenter has no network call. The coordinator owns ordinary-form interaction and device screenshots. This package includes no browser or live-provider run. [Local register text](REGISTER-TEXT.md).

Pin: Code commit 2691ab63f2f027b0c39f87e3522ff9f8d237f407. Code: src/studio/pricing/PricingResearchPanel.tsx; src/studio/procurement/supplierResearchFilters.ts; src/studio/procurement/supplierResearchFilters.test.ts; src/studio/procurement/supplierCandidateScope.ts. Re-proof: proof/growth/2026-12-04-p02-result-compatibility/README.md
