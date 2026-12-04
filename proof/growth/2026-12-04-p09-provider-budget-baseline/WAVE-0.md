# P-09 provider budgets and credentials, Wave 0

P-09 remains partial. Its acceptance requires server/native-only credentials and bounded requests. This checkpoint exercises the stock web service with synthetic replies to establish how it handles repeated requests and unknown billing. The test calls the same search function as the normal route. [Handover](../../../codex-work/CODEX-HANDOVER-2026-11-09.md) / [Route](../../../src/routes/api.pricing-research.ts) / [Service](../../../src/lib/pricingResearch.server.ts)

| Request | Measured result |
| --- | --- |
| Ask for 5 or 6 results | The service accepted 5. It rejected 6 as an invalid request (HTTP 400) before the injected provider ran. The 5-result request carried a nominal estimate of 2 credits. |
| Hold the first request in one process | Overlapping requests with the same ID and with a different ID each received retryable `busy` (HTTP 409). The provider call count stayed at 1. |
| Repeat after completion | The identical ID and body started a second provider job. Reusing the ID with a changed query started a third. The three replies reported missing usage (`null`), 1 and 0 credits respectively. |
| Use the same project, ID and body in two processes | Both entered their synthetic provider before either reply was released. Both reported `null` actual credits and a nominal estimate of 2. |
| Restart after the replies with missing usage | A fresh third process accepted the same request and reported 1 actual credit. |

Six simulated provider calls ran and all three child processes exited. The tested web service holds its active-request flag in process memory. A losing concurrent request receives no saved result, and an unreported charge leaves no shared reservation that blocks the next attempt in this path. The synthetic responses do not measure an external account's credit balance, billed amount or native-client behavior. [Measured output](baseline.json)

Run from the checkout root using its installed dependencies and a TypeScript-capable Node runtime. The replay resolves the checkout from its own file and verifies the four tracked production blobs before starting. The recorded runtime was Node 24.19.0. [Reproducer](reproduce.mjs)

```sh
node proof/growth/2026-12-04-p09-provider-budget-baseline/reproduce.mjs
```

Baseline commit `4399189a6838e363375cdb4e791fd1b5277ec250`. The next P-09 proof needs the same cases against durable, shared request and budget accounting, including an unresolved charge after restart.
