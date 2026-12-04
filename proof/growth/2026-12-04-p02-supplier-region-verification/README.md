# P-02 supplier and regional filters

The ordinary supplier search retained an out-of-scope catalogue page on the December baseline and on the combined candidate. Replaying the proposed chief adapter in memory made all ten independent checks pass. The production adapter on disk still needs that change. [Candidate patch](../2026-12-04-p02-supplier-region/chief-adapter.patch)

| Execution | Passed | Failed | Fixture replies | Live fetch attempts | Exit |
| --- | ---: | ---: | ---: | ---: | ---: |
| [December baseline](baseline.log) | 5 | 5 | 8 | 0 | 1 |
| [Combined candidate, ordinary service](unpatched.log) | 5 | 5 | 8 | 0 | 1 |
| [Combined candidate, proposed chief adapter loaded in memory](hook-replay.log) | 10 | 0 | 8 | 0 | 0 |

## What the service returned

The fixture places an independent supplier ahead of the requested supplier. In the ordinary service a one-link search kept the other supplier and discarded the later eligible catalogue page. With the hook loaded it kept only `trade.north-supply.example`. Excluding `south-supply.example` removed that host and its trade subdomain, kept the two eligible pages and displayed `excluding south-supply.example`. The fixture with no matching pages reported zero links, the requested supplier, Wellington, NZ and the completion time `2026-12-04T03:15:02.788Z`. That request started at `2026-12-04T03:15:02.773Z`. [Per-request results](hook-replay.log)

Both Wellington/NZ and Hobart/AU produced the same two pages in an unrestricted search. Each query forwarded and displayed its own requested country and location. The fixtures contain no supplier addresses. Older unrestricted results still decode. A supplier display name in the hostname field and a combined include/exclude request both failed before the fixture was consulted. The harness decodes each successful response with the production result schema, derives the panel's real search summary, checks the original query and request ID and bounds the completion time against the test process clock. [Executable checks](verify.mjs)

## Reproduce

Run from a clean product checkout with the existing dependencies and Node 24. The test passes an explicit synthetic environment and an in-memory provider response to `searchSupplierProducts`, the service the API route calls. An unexpected global fetch fails. The service and the shared display contract are imported from the tested checkout.

```sh
node proof/growth/2026-12-04-p02-supplier-region-verification/verify.mjs
node --import ./proof/growth/2026-12-04-p02-supplier-region/register-adapter.mjs proof/growth/2026-12-04-p02-supplier-region-verification/verify.mjs
```

The baseline was `27d318a32b291725326c0200c417ef31f90eaf33`. Independent harness checkpoint `bc15232dc` preserved the baseline failures. The local proof merge `9fc71aa4bad4298798e814cc07b1daa313b8cfc6` and product candidate `4745b9da5340d1e1df0ace2aaeaec94bf5915e67` share source tree `016d151b53a8c79cf12363f602f3fbdd89d7b5db`. The physical service blob was `eda54419e28e8b5f15c345ba503205d046e4da77` throughout.

The register asks for a result showing the selected country, supplier and search timestamp. The November handover records the owner's October decision to use fixtures. This receipt covers the service and shared display contract. Browser observations, actual supplier locations and paid-provider behavior require separate evidence. The X-14 register entry names the service file, so the chief owns the hook and its reproof. [P-02 register](../../../PROFESSIONAL-A-Z-CHECKLIST.md) / [CX-D work order](../../../codex-work/CODEX-HANDOVER-2026-11-09.md) / [Earlier September evidence](../2026-09-08-az3-pricing-research/README.md)
