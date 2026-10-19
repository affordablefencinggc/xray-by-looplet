# X-Ray branch and checkout map — 2026-10-20

This is the current branch/tree addendum to `HANDOVER-TAKEOVER-20261020-AZ-CROSSWALK.md`. It corrects the earlier checkout count after inspecting the sibling X-Ray repositories under `az-web-bundle-r2`. No customer plans or private sample documents were opened. No app code or A–Z assessment state was changed during this cleanup.

## Canonical working checkout

Use `C:\repos\xray-engine` on `codex/automatic-live-plan-trace-20261017` for the current app. This inventory was captured from `0673ad6d34a7227ca2b40abdd2566094104f7ef2` (`checkpoint: xray-branch-tree-handover-20261020`) and is now committed at the head of that branch as `checkpoint: xray-branch-tree-cleanup-20261020`. The branch is currently 75 commits ahead of `github/codex/automatic-live-plan-trace-20261017`; it has not been pushed. Port 8080 remains served from this checkout.

Exact PowerShell entry:

```powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'
git switch 'codex/automatic-live-plan-trace-20261017'
git rev-parse HEAD
```

This Git repository has two local branches and two registered worktrees:

| Branch | Checkout / tip | State |
| --- | --- | --- |
| `codex/automatic-live-plan-trace-20261017` | `C:\repos\xray-engine`, current cleanup checkpoint | Active canonical checkout. 3 modified tracked files and 2,748 untracked file paths remain outside the committed handover; do not stage or clean them as a batch. |
| `claude/scene-render-3js-20261017` | `...\xray-scene-render-claude`, `e9de1bfd` | Preserve. The remote tip matches. It has 42 commits not in the active branch and 32 modified tracked plus 16 untracked paths. |

The current active repository has these GitHub remote-tracking refs:

- `github/codex/automatic-live-plan-trace-20261017` at `04f96777`, 74 commits behind the active checkout and containing no commits unique to the remote tip.
- `github/claude/scene-render-3js-20261017` at `e9de1bfd`, matching the Claude branch tip.
- `github/codex/xray-ledger-completion-20261018` at `0af25991`, with 48 commits not present in the active branch. Preserve it.

A clean nested clone remains at `C:\repos\xray-engine\xray-engine`, branch `codex/automatic-live-plan-trace-20261017`, HEAD `d011b4cf`. It has no tracked, untracked, or ignored changes and contributes zero unique commits; it is 24 commits behind the active checkout. A prior removal attempt was blocked by local command policy; it remains untouched. Do not work from it or try to bypass that policy.

## Separate older app repository under `az-web-bundle-r2`

`C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app` is a distinct Git repository at `main`, HEAD `3e0d027e`. It is not the canonical current checkout. Its local `origin/main` tracking ref was gone, so the stale upstream setting was cleared; the main checkout is clean.

Four local branches and four registered worktrees remain in this repository:

| Branch | Checkout / tip | State |
| --- | --- | --- |
| `main` | `xray-app`, `3e0d027e` | Clean base. |
| `integration/trial-20261016` | `xray-integration-trial`, `bfffb899` | Clean, but contains the trial-only snapshot commit `b7225e65`; preserve. |
| `integration/verified-20261016` | `xray-integration-verified-20261016`, `87b68543` | Preserve as the verified integration line; it has one untracked path. |
| `claude/dxf-view-hookup` | `xray-recovery-claude-port`, `2ddccfc7` | Preserve; it has one untracked path. Its commit is also an ancestor of the verified integration line. |

Cleanup in this repository removed these redundant local branch names after checking that their commits remain reachable:

- `feat/closeout-sc09-remainder` (`872a862c0051085b2b32bd7e9959a0c5baa5d62e`) was already merged into `main`.
- `claude/port-xray-engine-work-20261015` (`cdddcad2a846ee4c5287505e6fed4b5cbabfd0f7`) and `recovery/full-studio-20261011` (`f757a620e3d1d1f460d657af09ac900ea97179a9`) are ancestors of `integration/verified-20261016`.
- The clean `xray-recovery` linked checkout and `codex/takeover-wardoo-plan-trace` branch (`97c39f24fa82eade3cc32c0d0f053de4546321e7`) were removed after confirming that commit is an ancestor of `integration/verified-20261016`. The worktree had no tracked or untracked source changes. It contained 86 ignored paths, including caches and generated outputs such as `.pytest_cache`, `.vercel`, `engine/cad/bin`, and Python `__pycache__`; the full set was not individually classified before removal. Those ignored paths were removed with the checkout. The commit history remains in the verified branch.

A final worktree listing showed no stale registrations in either repository. Dry-run worktree pruning also reported no remaining stale entries.

## Separate Claude ledger checkout

`...\az-web-bundle-r2\xray-claude-standalone` is its own repository, not a worktree of either repository above. It has two local branches:

- `codex/xray-ledger-completion-20261018` at `0af25991`, matching its GitHub branch. It has 49 modified tracked files and 169 untracked paths; preserve all of it.
- `claude/scene-render-3js-20261017` at `e9de1bfd`.

Do not merge, reset, delete, or stage its working files as part of general cleanup.

## Other related folders

These paths are not Git repositories and were left untouched: `xray-app-backup-pre-git`, `xray-recovery-evidence`, and `C:\repos\xray-engine-proof-archive-20261019`. Other projects under `C:\repos` are outside this X-Ray cleanup.

## Cleanup boundary

No remote branch was deleted and nothing was pushed. The remaining local branches are retained because their checkouts hold unique commits or uncommitted files. The active canonical checkout remains dirty with 3 tracked changes and 2,748 untracked paths; the full source tree was not made clean, staged, or reset. The 375-row A–Z count and assessment states were not changed by this branch/tree work.
