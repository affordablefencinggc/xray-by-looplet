# SC-01 Reconcile the finish-line map

Requirement: resume the OpenRouter mapping from the ledger check, survey the tracked application trees, identify independent work and commit the verified local checkpoint. Source baseline `2025f4beb2c31ba4068c1ba89d31d4cb9f7cca3e`. The preceding register change is wave 152 at `464fdc6f388c62eafd2768068ead0a711d742d48`.

## Executed checks on 4 December 2026

- `node scripts/register-status.mjs` reported 102 of 375 verified, 273 open, 126 open across the 16 launch categories. The categories contain 227 rows.
- `node scripts/build-countdown.mjs` reported 107 in the proof pool, 147 in the build pool, zero in progress and 19 dependency-blocked. It measured 0.00 verified rows per day in the preceding seven days and could give no finish date.
- A Python standard-library CSV read and an independent row-by-row Markdown comparison found 375 unique IDs in each, 102 checked, and matching names, states, checkboxes and assessment text. Acceptance wording differed for C-13, D-14 and T-10. The existing generator overlays reviewed state, tick, assessment and paths onto catalogue entries but reads each item's acceptance from the catalogue.
- Reading only the master-table rows in `XRAY-PRODUCTION-CLOSEOUT-LEDGER.md` gave 18 done and 2 pending (SC-18 and SC-20). The A-Z register has Q-13 failed, Z-02 gap, Z-03 partial and Z-13 verified. These observations use the recorded rows. They do not constitute new artifact or installed tests.
- The seven stored browser results and ten close summaries preceding the workload check in `proof/growth/2026-09-24-stability/verify.mjs` passed their archival assertions. Replaying the full verifier at the baseline exited 1 with `ENOENT` at `native/all-workloads.json`. The earlier separate local qualification records another ten closes. Neither observation measures the current installed app.
- `git ls-tree -r -z --name-only 2025f4beb` gave 65,228 tracked paths. Subtrees include 61,709 in proof, 1,631 in src (1,529 studio), 226 in planning, 176 in scripts, 162 in engine (118 Python) and 25 in src-tauri. The map groups the remaining paths by role.
- `git show -s` and first-parent history identified wave 41 C-02 at `dea08c58c`, wave 43 I-08/I-14/I-04 at `4c9c7570f` and wave 48 I-08 verification at `3eafbddd2`.
- `node scripts/coord/board.mjs status` at the start returned six pre-existing claims marked older than 12 hours. All were left with their owners.

## Existing branches inspected

Local Git reads and fetches into the private clone compared candidate tips with the integration baseline. The counts below use `git diff --name-only <merge-base> <tip>`. Every changed path in these comparisons begins with `proof/`. The proposed row decisions were read from the packages' TICK-READY files. The F-13 file explicitly records a partial result.

| Branch tip | Merge base | Changed paths | Proposed ticks |
|---|---|---:|---|
| `f6907cba6850c0c26c7a50fd00a8cc67cadbdd37` | `464fdc6f388c62eafd2768068ead0a711d742d48` | 245 | U-01, Q-05, Z-11 |
| `a85df493a026562b1348d3c52c03a7e67c6e05b3` | `bcc4fc12c4d8732ba795169affd65caa6e1decb9` | 339 | R-09, R-14 |
| `2e16ab0be5cd2132bffccb2919180accf9e8e6ee` | `bcc4fc12c4d8732ba795169affd65caa6e1decb9` | 71 | D-11 |

## Diff and limits

The local commit labelled `# checkpoint: finish-line-map` contains the exact diff to the master map and this step. Reproduce the diff with `git show ":/# checkpoint: finish-line-map$" -- FINISH-LINE-MAPPING-MASTER.md`. This step inspected tracked files, used existing read-only reporters, and checked branch ancestry. Product journeys inside the six candidate packages still require the chief's review on the intended integration tree.

## Combined local checks

The combined code commit was `b10e553afdd6913485b98a468ea839dc686cb71a`. The later map and gate receipts are documentation. The following checks used the private clone.

| Check | Executed result |
|---|---|
| `node --test --test-reporter=tap "planning/professional-coverage/*.test.mjs" planning/industry-work/coordination.test.mjs scripts/register-status.test.mjs scripts/finish-line-smoke.test.mjs` | 58 tests, 58 passed, zero failures or skips. The file glob was expanded into individual arguments before invoking Node. |
| `node scripts/proof-expiry.mjs --json --strict-register` | Exit 0. All 25 verified package rows current, zero expired or unpinned. All 77 other ticked rows current, zero expired, missing dependencies or missing/invalid pins. The same report lists 31 older partial-row pins. |
| `node scripts/register-status.mjs --check-export` | Delivery source exited 1 with C-13, D-14 and T-10. The corrected trial exited 0 with 375 rows compared and zero differences. `git apply --check` accepted the catalogue patch against the combined branch. |
| `node proof/growth/2026-12-04-finish-line-reload-diagnostic/verify.mjs` | Three recorded profiles validated, five ready standalone documents per profile, 17 capture hashes checked, and zero remaining job processes. The live diagnostic's recorded exit 1 is preserved. |

The source-test retry, TypeScript, production web build and original source-test timing failure have their own [gate record](../../2026-12-04-finish-line-gates/steps/GATE-01.md).
