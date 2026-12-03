# REG-01. Check the published requirements against the reviewed register

The OpenRouter handoff asked whether the A-Z export was stale. The register status command now has a read-only `--check-export` mode that exits nonzero for differences. It compares the requirement name, full acceptance sentence, state, checkbox and assessment by ID. Duplicate, missing, unexpected and malformed rows produce diagnostics.

Source commit `9ccb02123114f1d68dfe45ba282cbd2be9f7743b` changes `scripts/register-status.mjs` and its existing test suite. The checks below ran locally on Windows with Node 24.19.0.

| Check | Result |
|---|---|
| `node scripts/register-status.mjs --check-export` at integration `2025f4beb` | Exit 0. The previous command ignored the flag and printed its usual totals. |
| `node --test --test-reporter=tap scripts/register-status.test.mjs` with the new tests before implementation | Exit 1. The named `checkRegisterExport` export was missing. |
| The same focused suite after implementation | 6 passed, 0 failed. Fixtures independently exercise all five field differences, ID errors, reordered rows, CSV quoting, punctuation and three Markdown separator styles. |
| Skip acceptance comparisons in a disposable copy, run the suite, restore the exact bytes and rerun | The changed-field test failed as predicted, with 5 passed and 1 failed. Restoring the implementation brought it back to 6 passed. |
| `node scripts/register-status.mjs --check-export` against the committed CSV | Exit 1. All 375 IDs are present. C-13, D-14 and T-10 differ on the acceptance sentence. The command prints both versions for each ID. |
| Existing listing commands | The default reports 102 of 375 verified, 273 open. `--rows C,D,T` reports 9 open, and `--lane A` reports 117 open. All exit 0. |
| `node scripts/proof-expiry.mjs --strict-register --json` on the code commit | Exit 0. All 25 verified package rows and all 77 other ticked rows have current pins. The report separately lists 31 stale partial package rows. |

This check compares published row definitions. Product behaviour, proof freshness and release qualification have their own acceptance checks. The command reads two local files. The evidence is command output for a nonvisual change.
