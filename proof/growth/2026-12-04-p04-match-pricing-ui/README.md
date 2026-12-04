# P-04 pricing a reviewed supplier match

The worksheet offers a separate choice for each accepted product match when storage supports the link. The action takes the selected match ID, previews its source and adds its full requested quantity through the existing worksheet save callback. The source book, revision, row and currency come from the reviewed match. An older strict worksheet reader hides the action and refuses creation of a linked line. [Component](../../../src/studio/procurement/AcceptedMatchPriceSection.tsx) / [Worksheet host](../../../src/studio/pricing/PurchaseOrderSection.tsx) / [Pricing service](../../../src/studio/procurement/acceptedMatchPricing.ts)

| Rehearsal | Result |
| --- | --- |
| [Physical storage](physical.log) | The section was absent. The price action refused to create a linked line. Exit 0. |
| [Previous worksheet host with proposed storage](old-host.log) | Deliberate red. The host lacked the action when no supplier offers existed. Exit 1. |
| [Current host with proposed storage](proposed.log) | Both independent requests appeared. The preview showed the selected source, named reviewer and amount. After a seeded save and production reparse the East receipt remained tied to its own request and the West match was still available. Exit 0. |

The synthetic source is a 101-byte CSV with SHA-256 `65b88edc4343e582bfd5edc0ecf887df7cd3f94d2e9b392026b3ad436a365647`. Both requests specify grade A, 40 mm, zinc and 3 ea at AUD 12, yielding AUD 36.00. Both use revision 1, row 2. Their distinct match IDs end in 12 and 13. A fresh host starts without a selection. Read-only and saving states disable the controls. The preview uses the monetary calculation returned by the ordinary pricing service. [Fixture with optional prepriced East request](fixture.mjs) / [Original CSV and parser](../../../src/studio/procurement/acceptedMatchPricing.fixture.ts)

The receipt covers React server rendering of the ordinary worksheet host, a selected review and the reopened project. Rendering invoked the save callback zero times. Click behavior and responsive layout require separate browser observations. The chief's proposed storage changes ran in memory. [Executable checks](verify.mjs) / [Proposed storage hook](../2026-12-04-p04-accepted-match-pricing/chief-worksheet.patch)

Run from the repository root with existing dependencies.

```sh
node proof/growth/2026-12-04-p04-match-pricing-ui/verify.mjs physical
node --import ./proof/growth/2026-12-04-p04-accepted-match-pricing/register-worksheet.mjs proof/growth/2026-12-04-p04-match-pricing-ui/verify.mjs old-host
node --import ./proof/growth/2026-12-04-p04-accepted-match-pricing/register-worksheet.mjs proof/growth/2026-12-04-p04-match-pricing-ui/verify.mjs proposed
```

Strict TypeScript checking of the two component entry points exited 0. Component checkpoint `45a5e2150` and storage rehearsal `0e7c719c0` are merged at `723d102f102e3754ded63f131b63c4435016f299`. [Wave 0](WAVE-0.md)
