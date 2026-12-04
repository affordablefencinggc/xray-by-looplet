# Estimate form, failure retry and immediate repeat submission

The replay invokes the actual `PricingResearchPanel` form, field and retry handlers, including direct calls that bypass browser-disabled button behavior. It renders the component with deterministic hook slots, refs, UUIDs and synthetic fetch responses. It uses the product request builder and validated failure envelopes. No browser, provider, database or project storage is used. [Replay](../form-handlers.mjs)

| Case | Old component | Updated component |
| --- | --- | --- |
| Confirmed unavailable, all search fields filled, submit invoked | 1 POST | 0 POSTs |
| Unchanged non-retryable 503, manual submit followed by manual retry | POST count rose from 1 to 2 to 3 | Count stayed at 1 throughout |
| Retryable 502, manual retry with unchanged fields | 1 original, 1 manual retry, fresh ID | Same |
| Non-retryable 503, edit location and manually retry | 1 original, 1 manual retry, fresh ID, submitted Gold Coast | Same |
| Two immediate calls to the same submit closure | 2 POSTs and the first signal aborted | 1 POST with its original signal active |

The old file was read from `d03a9f7efb254fa8673501f9ff6ea9083707a9f0`. Two of five expectations passed, and the command exited 1. At `6ae68c433d4eb65a391cab323fa947c93484a74d`, five of five passed and the command exited 0. Both receipts reproduced byte for byte on a second run. These checks cover component behavior. Screen layout has separate evidence. [Before](../form-before.json) / [After](../form-after.json)

```sh
node proof/growth/2026-12-04-p09-budget-verification/form-handlers.mjs --stock
node proof/growth/2026-12-04-p09-budget-verification/form-handlers.mjs
```
