# Two PostgreSQL connections entering the same budget decision

The registered supplier-search POST and its normal `getSql()` pool ran with a synthetic provider and a temporary PostgreSQL 17.11 database. Separate Node processes used distinct, non-superuser database sessions. A third connection held the provider account row. Before that lock was released, PostgreSQL reported both requests waiting inside the production reservation function. [PostgreSQL receipt](../postgres.json)

| Worker | PostgreSQL backend PID | Observed wait |
| --- | ---: | --- |
| `p09_http_alpha` | 103 | `Lock / transactionid` |
| `p09_http_beta` | 106 | `Lock / tuple` |

The configured allowance was 2. Once the row was released, `pg-alpha` reached the provider once. The distinct competing ID got 429. A duplicate of the winner got 409. Both refusals made zero provider calls. The winning reply omitted usage, leaving one 2-credit reservation with null actual usage.

The test stopped both Node workers and restarted PostgreSQL on the same disposable volume. It checked the later postmaster start time and reopened the identical ledger. Fresh workers continued to refuse the duplicate (409) and a distinct request (429). A late confirmed zero released the hold. The previously refused ID then returned a reported zero. A subsequent reported 3.5 on a 2-credit reservation was recorded in full. The next request got 429. The final three ledger rows held actual credits of 0, 0 and 3.5. Late confirmation called the production store directly.

The official cached image was `sha256:b8faeff7712663c2773a190181e1246e37e364b887611c04658c28b44e2408fe`. The fixture ran as the `postgres` OS user, with all Linux capabilities dropped, a read-only root filesystem, an internal Docker bridge, 0.5 CPU and 256 MiB. Docker Desktop supplied no published endpoint for the internal bridge. A host loopback listener forwarded PostgreSQL's wire protocol through local Docker exec. The application used its real connection pool and the normal deploy migrator, which applied the SQL once and reported up to date on the second run. Hosted Neon and a paid provider were outside the run. [Fixture](../postgres.mjs)

On Windows with the recorded image already present in the local `desktop-linux` Docker context, use a new evidence directory. The runner verifies its CPU Job before resuming Node. The successful run used harness `f01930f71cb58ee17f340e3f3f2b09c55faf8c37` and product `6ae68c433d4eb65a391cab323fa947c93484a74d`. The test verified the task label before removing each generated object. The container, network and volume were absent afterward, both request workers exited, and the Job recorded zero residual and final active processes. [Job receipt](../postgres-job.json)

```sh
python proof/growth/2026-12-04-p09-budget-verification/run-capped.py <new-local-evidence-directory> --postgres
```
