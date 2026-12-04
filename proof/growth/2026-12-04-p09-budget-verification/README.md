# P-09 shared pricing research budget verification

With a configured allowance of 2 credits, the integrated HTTP handler allowed one two-credit supplier search to reach the synthetic provider. While that request was held, a second Node worker received HTTP 409 for its duplicate and HTTP 429 for another request. Both refusals occurred before provider dispatch. The original route dispatched both competing searches in the equivalent stock controls. [Stock negative controls](steps/SC-00-stock.md) / [Integrated checks](steps/SC-01-integrated.md)

The two independent request workers called the production HTTP factory, dispatch wrapper and SQL store. A separate broker applied the real migration to one disk-backed PGlite database. The test supplies a fixture store and synthetic provider through the factory's dependency parameters. It also exercises the registered GET and POST directly with the production defaults and a synthetic operator configuration lacking a shared database. All request responses use the normal HTTP body and schema. [Fixture](verify.mjs) / [Request worker](request-worker.mjs) / [SQL broker](sql-broker.mjs)

Run the green Windows Job with a new evidence directory. The runner starts Node suspended, applies the 20% aggregate CPU cap, then resumes it. A TypeScript-capable Node runtime can also run `verify.mjs` directly. [Job receipt](job.json)

```sh
python proof/growth/2026-12-04-p09-budget-verification/run-capped.py <new-local-evidence-directory>
```

An additional local PostgreSQL 17.11 replay observed both production HTTP workers waiting in the actual database reservation function before a two-credit race was released. It used the real deploy migrator, default HTTP factory and production connection pool. The ledger survived a PostgreSQL restart and two fresh request workers. [Distinct-session replay and cleanup](steps/SC-03-postgres.md)

P-09 remains partial. The two SQL checks cover a single cumulative provider account. Hosted services, actual supplier charges, operator reconciliation tooling and the native client remain outside this checkpoint. [Embedded SQL output](http-sql.json) / [Local PostgreSQL output](postgres.json)

The Estimate form blocked submissions after a confirmed unavailable status and after a non-retryable refusal with unchanged inputs. A deliberate manual retry after a retryable failure or a field edit got a fresh ID. Two immediate form events produced one outstanding request. The component check passed five of five expectations. Its product commit preserves all eight HTTP/SQL blobs recorded in the earlier gate. [Before and after component checks](steps/SC-02-estimate.md)

Pin: Code commit 6ae68c433d4eb65a391cab323fa947c93484a74d. Code: src/routes/api.pricing-research.ts; src/lib/pricingResearchHttp.server.ts; src/lib/pricingResearchBudget.server.ts; src/lib/pricingResearchBudgetStore.server.ts; migrations/0001_pricing_research_budget.sql; src/studio/pricing/PricingResearchPanel.tsx. Re-proof: proof/growth/2026-12-04-p09-budget-verification/README.md
