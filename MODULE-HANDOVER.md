# X-Ray handover · P-09 current, P-10 queued

**Resume with the integration chief on P-09.** The local delivery is in `C:\repos\xray-engine-codex-t1` on `feature/p09-local-queue-dec04`. The latest product and proof checkpoint is `01c8b1abb`. The shared integration branch was at `2025f4beb` when this handover was prepared.

| Measure | At handover |
| --- | --- |
| Overall register | 102 of 375 verified (27.2%). Of the 273 open rows, 107 are partial, 146 gap, 19 dependency-blocked and one failed (Q-13, installed-app verification). |
| P-09 · Provider budgets and credentials | Partial. Six of nine handoff steps checked, 6.7/10. |
| P-10 · Search cancellation and retry | Partial. One of six handoff steps checked, 1.7/10. The three-case diagnostic awaits its first run. |

Daniel supplied an overall review of 6/10. DeepSeek’s P-09 section rating is pending after HTTP 429. The handoff scores above measure completed steps. [Live checklist](MODULE-TODO.md)

## What the next operator can rely on

| Local revision in t1 | Executed evidence |
| --- | --- |
| `f41198539` on `feature/p09-checked-candidate-dec04` | Both the suite-manifest and cancellation-inventory amendments were applied. All 645 suites were registered. The stock source runner finished 17 batches with 6,649 passes, zero failures and one skip. The patch package is `7c89423e9`. [Full-suite receipt](proof/growth/2026-12-04-p09-stock-run/result.json) |
| `bda0c3f03` and `67f777b46` on the delivery branch | Windows PowerShell 5.1 saves and retrieves the Firecrawl key through Windows Credential Locker and launches the compiled pricing server with the normal preview settings. [Launcher and operator commands](proof/growth/2026-12-04-p09-windows-vault/steps/P-09.md) |
| `01c8b1abb` on the delivery branch | Fresh processes saved, read and replaced a synthetic key. The compiled server reported the provider available when enabled and refused the disabled search with HTTP 503. The fixture removed its vault entry and released its ports. The three focused P-09 suites passed 32 tests. This evidence covers the Windows-hosted server. The packaged Tauri pricing workflow remains unverified. [Windows receipt](proof/growth/2026-12-04-p09-windows-vault/result.json) |

The budget checks also proved that concurrent workers share one allowance, duplicate requests stay blocked after restart, and unknown charges retain their holds. A rejected supplier response reporting seven credits was charged all seven. [Budget evidence](proof/growth/2026-12-04-p09-provider-budget/steps/P-09.md)

## P-09 · Three open checks

1. **Integration chief** — Bring the cumulative P-09 code, its registered suites, both tested amendments and the Windows launcher changes onto the integration candidate. The 18 added manifest entries depend on suite files from the cumulative branch. Run `node scripts/run-src-tests.mjs` on the resulting shared revision and record its SHA, pass/fail/skip totals and log. The earlier 6,649-pass run belongs to `f41198539`. [Integration package](proof/growth/2026-12-04-p09-local-integration/README.md)
2. **Implementer and checker** — Prove tenant authorization before credit reservation. A request against another tenant’s project must leave the ledger unchanged and make zero supplier requests.
3. **Billing checker** — Compare recorded charges with a live provider statement and reconcile outstanding holds. The existing billing fixtures and synthetic Windows key do not provide a live statement.

## P-10 · Fresh-session starting point

The parked t1 preview work is on `feature/p10-preview-cancel-parked-dec04` at `dec538840` and includes a change to `scripts/preview-built.mjs`. The diagnostic itself is in **t3**, on `feature/p10-transport-independent-dec04` at `e46bac129`. From a checkout of that revision, run:

```powershell
node proof/growth/2026-12-04-p10-response-body-cancel/verify.mjs
```

Check cancellation before headers and during the response body. Each should close the socket and allow one explicit retry with a fresh request ID. The control is a fully received malformed HTTP 200 response: it should produce one POST and disable retry. Return failures to the repairer, then have the same checker rerun all three cases before local shipment. [Queue and acceptance cases](MODULE-TODO.md)
