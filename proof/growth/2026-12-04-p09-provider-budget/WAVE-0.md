# P-09 provider credit reservations

The committed [starting measurement](../2026-12-04-p09-provider-budget-baseline/WAVE-0.md) is at `379fe790d5367fc5a0d2b4088b4ae39b83f36e74`. Two independent processes dispatched the same synthetic search, and a third dispatched it after a restart. A different request in another process also reached the provider while the first request held the whole fixture allowance. P-09 is partial in the authoritative register.

| Slice | Required change and check |
| --- | --- |
| SC-01 | Reserve once per request in a shared SQL database before a provider dispatch. Competing requests must see the same remaining allowance. Duplicate IDs stay consumed across restarts. |
| SC-02 | Settle known usage, including zero, fractions and overruns. Missing usage and uncertain post-dispatch failures retain their original reservation. An aborted reservation must never start a late search. |
| SC-03 | Exercise the normal HTTP route and public status contract. Exercise both real independent workers and a reopened synthetic database, run the combined gates, and record outstanding supplier, authorization and native scope. |

The operator supplies a cumulative whole-credit allowance for the shared Firecrawl account in this database. A client cannot select a budget or replenish it by changing its project ID. No automatic billing-period reset is assumed. A provider can report more than its nominal estimate. The recorded charge must then use the actual amount. The unconfigured and disabled provider paths should continue to work without initializing a database. Proof uses synthetic local data.
