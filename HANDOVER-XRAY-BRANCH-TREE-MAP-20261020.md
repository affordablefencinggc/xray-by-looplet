# X-Ray branches and checkouts — current map (2026-10-20)

## Live refresh — 2026-10-20 12:21 Australia/Brisbane

This inventory snapshot was captured at 12:21 and supersedes all earlier current-state snapshots below. Older entries are historical records. The handover checkpoint that records this snapshot adds one local commit after the baseline. No A–Z requirement status was changed.

### Canonical repository

- Active checkout baseline: `codex/automatic-live-plan-trace-20261017` at `00227f4b9c7775e686b78cc8a411bc14f4034876`, 92 commits ahead and 0 behind `github/codex/automatic-live-plan-trace-20261017` (`04f96777`). This count is the pre-checkpoint snapshot; the handover commit itself is not included.
- Two local branches exist here, and both are checked out: the canonical Codex branch above and `claude/scene-render-3js-20261017` at `e9de1bfd`.
- The branches share merge base `df750711`; 138 commits are reachable only from the canonical branch and 42 only from the Claude branch. Its linked worktree has 32 modified tracked files and 16 untracked files. Preserve it; it contains unique history and active edits.
- The `github` remote advertises three branches: canonical Codex (`04f96777`), Claude scene-render (`e9de1bfd`), and ledger completion (`0af25991`). The last is checked out in the separate standalone clone below. `github/HEAD` points to Claude. `origin` is a local bare mirror of the older repository, not the active GitHub destination.
- The canonical checkout has 3 modified tracked files (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and 2,803 untracked file paths. Keep them; do not bulk-stage or clean them.
- Registered worktrees in this repository: the canonical checkout and the linked Claude scene-render worktree.

### Separate clones and archives

| Copy | Branch / tip | Current state | Disposition |
| --- | --- | --- | --- |
| Standalone ledger clone | `codex/xray-ledger-completion-20261018` / `0af2599191d6` | Matches its GitHub branch; 48 commits not in the canonical branch, 49 modified tracked files, 169 untracked files, and the existing `privacy-cleanup-preserve-standalone-work` stash. | Preserve all local edits, files, commits and stash. |
| Proof archive clone | `codex/automatic-live-plan-trace-20261017` / `e3bab28dd89c` | 9 commits behind canonical, no unique commits; 21 tracked Markdown files still show end-of-line whitespace changes. An exact-path restore did not clear them. | Keep the archive as found; it is not clean. |
| Legacy `xray-app` repository | `main` / `3e0d027eafc4` | Main is clean. Three archive branches have unique commits beyond main: integration-trial 64, integration-verified 67, Claude DXF hookup 65. Two linked archive worktrees each retain one untracked `render.html`. | Keep the legacy history and both render files. |
| Local bare mirror of the older repository | `main` plus six feature heads | Seven refs: `main`, `claude/scene-render-3js-20261017`, `codex/automatic-live-plan-trace-20261017`, `feat/architect-cad-engine`, `feat/closeout-sc09-remainder`, `feat/model-wireframe-navigation`, and `feat/v1-production-ready`. | Keep isolated; this is not the active remote or canonical branch set. |
| Non-Git recovery copies | saved backup/evidence folders | No Git refs to prune. | Preserve as recovery assets. |

### Cleanup result

- `git worktree prune --dry-run` found no stale registrations. Dry-run pruning of both canonical remotes found no stale remote-tracking refs; a fresh `git ls-remote` confirmed the three GitHub heads listed above and their exact SHAs.
- No branch or checkout is safe to delete: the active branches have unique commits or dirty work; the legacy archive branches have unique history; the proof archive has local edits; and the remaining folders are recovery assets.
- No branch/worktree was deleted, renamed, history-rewritten, merged, or pushed. The targeted restore in the proof archive left its 21 changes present. A temporary stash was confirmed to duplicate the still-present diff and removed; the archive has no stash now. No application source or A–Z status changed as part of this inventory.
- The next safe consolidation is to review and integrate unique commits and dirty work by feature, then retire a branch only when its work is accounted for and its checkout is clean. Bulk deletion now would lose work.

## Verified refresh — 2026-10-20 12:04 Australia/Brisbane

This is the current, command-verified state. It supersedes the older point-in-time counts and cleanup conclusions below. The A–Z catalogue and requirement statuses were not changed by this branch/tree audit.

### Canonical checkout and its two branches

| Checkout | Branch / tip | Relation and working state | Disposition |
| --- | --- | --- | --- |
| `C:\repos\xray-engine` | `codex/automatic-live-plan-trace-20261017` / `d4393522` | Upstream `github/codex/automatic-live-plan-trace-20261017` is `04f96777`; local is 90 commits ahead. Three tracked files are modified and 2,791 paths are untracked: 2,789 under `proof/`, plus `eng.traineddata` and the 95-byte `0` pointer file. | Canonical active checkout. Keep the existing changes; do not bulk clean or stage them. |
| `%USERPROFILE%\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017` / `e9de1bfd` | Tracks `github/claude/scene-render-3js-20261017`. Merge base with canonical is `df750711`; canonical has 136 commits Claude does not, and Claude has 42 commits canonical does not. It has 32 modified tracked files and 16 untracked files. | Registered active worktree with unique commits and dirty work. Preserve; do not merge, reset, or remove as cleanup. |

Only those two local branches exist in the canonical repository, and both are checked out in its two registered worktrees. The remote `github` currently advertises three heads and all three match the local remote-tracking refs: Claude at `e9de1bfd`, canonical Codex at `04f96777`, and ledger Codex at `0af25991`. `github/HEAD` points to the Claude branch. The separate `origin` remote is a local bare mirror of the older repository; it is not the active GitHub destination. Neither remote has a stale ref in the dry-run prune checks.

### Other X-Ray working copies and saved work

| Location | Branch / tip | Current state | Disposition |
| --- | --- | --- | --- |
| `%USERPROFILE%\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018` / `0af25991` | Separate clone; its tip is six commits beyond Claude's `e9de1bfd` (48 commits beyond the common `df750711` base). It has 49 modified tracked files, 169 untracked files, and stash `privacy-cleanup-preserve-standalone-work`. Its branch matches `github/codex/xray-ledger-completion-20261018`. | Preserve the six commits, dirty changes, untracked files and stash. The tip is not present in the canonical clone's object database. |
| `C:\repos\xray-engine-proof-archive-20261020` | `codex/automatic-live-plan-trace-20261017` / `e3bab28d` | Separate proof clone; seven commits behind canonical, no unique commits, 21 modified tracked Markdown files, and no untracked/ignored files. All 21 tracked diffs disappear with `--ignore-space-at-eol`, so the changes are line-ending-only. | Already an archive, not a live worktree. Preserve its checkout and local formatting state; do not delete it during cleanup. |
| `%USERPROFILE%\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app` | legacy `main` / `3e0d027e` | Separate legacy repository with a clean main checkout. Its local refs are `main`, archived verified integration, archived DXF hookup, and archived integration trial. Those archived branches are respectively 67, 65, and 64 commits beyond legacy `main`. | Keep separate from the canonical repository; these commits are not a stale branch list in `xray-engine`. |
| `...\archive\legacy\xray-integration-verified-20261016` and `...\archive\legacy\xray-recovery-claude-port` | archived branches / `87b68543`, `2ddccfc7` | Registered legacy worktrees; tracked files are clean. Each has one untracked `scripts/scene-render/render.html`. | Preserve both render files and trees. |
| Local bare mirror `%USERPROFILE%\Documents\Codex\2026-09-29\ple\work\mirrors\xray-by-looplet.git` | seven legacy heads | Older local mirror with `main`, two Codex/Claude heads and four feature heads. Its heads differ from the live older GitHub repository in places. | Keep isolated; do not prune or use it as the active push target. |
| `xray-app-backup-pre-git`, `xray-recovery-evidence`, and `C:\repos\xray-engine-proof-archive-20261019` | non-Git saved folders | No Git history/branch state to prune. | Preserve as recovery/source archives. |

`C:\repos\xray-engine\xray-engine` resolves to the canonical repository root; it is not a second checkout.

### Cleanup result

- `git worktree prune --dry-run --verbose` found no stale registrations in the canonical repository or legacy repository.
- `git remote prune --dry-run` found no stale remote-tracking refs for the checked remotes.
- There is no branch or worktree that is both stale and clean to remove. Every branch/tree candidate either has unique commits, tracked or untracked edits, saved stash data, or a distinct legacy/recovery role.
- No branch, worktree, commit, stash, proof file, or remote ref was deleted, renamed, reset, merged, or pushed. This is intentional: the scan found no safe disposal candidate.
- The canonical checkout remains dirty (three tracked edits and 2,791 untracked paths). Those existing edits are outside this cleanup record and must be reviewed by owner before any staging or removal.

## Live state refresh — 2026-10-20

This refresh supersedes the canonical tip and archived-proof-checkout state described below; the other repository details remain a point-in-time inventory from the original scan.

- Canonical checkout: `C:\repos\xray-engine`, branch `codex/automatic-live-plan-trace-20261017`, latest application proof tip before this map refresh `e6a31f22a476f6f73cb8b7da772cd111e7f40b9e`. The branch has not been pushed. The existing local app on port 8080 remains running from this checkout.
- Current registered worktrees: canonical checkout plus the preserved Claude scene-render worktree at `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude`.
- The proof clone is a separate, unregistered checkout at `C:\repos\xray-engine-proof-archive-20261020`, branch `codex/automatic-live-plan-trace-20261017`, HEAD `e3bab28d`. A fresh read-only status check found 21 modified tracked Markdown files and no untracked files. Treat those edits as preserved work requiring owner review; the old “archived intact/clean” statement below describes only the earlier archive operation and is no longer current.
- The canonical checkout has three unrelated tracked edits (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and a large untracked proof/research backlog. The survey-intake and its proof are committed separately. No `git add -A`, `git clean`, or bulk deletion was run.
- The branch cleanup did not delete unique or dirty work. Keep the Claude worktree and standalone ledger clone; do not treat the newly modified proof archive as disposable.

## Scope and canonical working checkout

This map covers the X-Ray roots discovered in a read-only scan of 244 Git-metadata-bearing directories under the checked `C:\repos`, `az-web-bundle-r2`, and mirror roots, plus the separately named `danielsivyer4567/xray-by-looplet` fork. It lists the canonical repo and linked Claude worktree, proof clone, standalone ledger clone, legacy `xray-app` repo and linked worktrees, and local bare mirror. Unrelated project contents were not inspected.

- Active development: `C:\repos\xray-engine`, branch `codex/automatic-live-plan-trace-20261017`.
- Latest revalidation 2026-10-20 before this map edit: HEAD `25ea10d61393bdeb4b381ce6fce760693901af83`, 86 commits ahead and 0 behind local tracking ref `github/codex/automatic-live-plan-trace-20261017` at `04f96777`. At that point the root had 9 modified tracked files and 2,805 untracked entries (2,814 total), counted with `git status --short --untracked-files=all`. This map edit adds one tracked change; after its dedicated commit the pre-existing 9 tracked changes and 2,805 untracked entries remain. This supersedes earlier point-in-time status counts in this map. No push was made during the cleanup.
- The `github` remote points to `affordablefencinggc/xray-by-looplet-claude-work`. The `origin` remote is a local bare mirror of the older `xray-by-looplet` repository. Do not treat matching branch names as the same history.
- The preview at `http://127.0.0.1:8080` is served from this checkout by PID 58748; the A–Z page returned HTTP 200.
- Preserve the current local work: 9 modified tracked files and 2,805 untracked entries, including the existing ledger/proof changes and active survey work. The handover map itself is the only additional tracked edit made for this inventory. No A–Z status changed.

## Active and separate work lines

| Path | Branch / HEAD at inventory time | State and disposition |
| --- | --- | --- |
| `C:\repos\xray-engine` | `codex/automatic-live-plan-trace-20261017` / `25ea10d6` | Canonical checkout; 9 tracked edits and 2,805 untracked entries. |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017` / `e9de1bfd` | Linked worktree; 42 commits unique to this branch, 32 tracked edits and 16 untracked files. Preserve. |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018` / `0af25991` | Separate clone; 48 commits unique to this line, 49 tracked edits, 169 untracked files, and stash `privacy-cleanup-preserve-standalone-work`. Preserve. |
| `C:\repos\xray-engine-proof-archive-20261020` | `codex/automatic-live-plan-trace-20261017` / `e3bab28d` | Redundant proof clone archived intact. It is 3 commits behind canonical with no unique commits; its 21 tracked differences are line-ending-only, and it had no untracked or ignored files. |

The canonical repository has two local branches (`codex/automatic-live-plan-trace-20261017`, `claude/scene-render-3js-20261017`) and two registered worktrees (canonical plus Claude scene). Codex is the active application branch; Claude has 42 unique commits and dirty work. Both remain.

## Legacy integration repository and archived branch

The legacy repository is `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app`, with `origin` set to `https://github.com/affordablefencinggc/xray-by-looplet.git`. Its current local branches are:

- `main` at `3e0d027e` — legacy base checkout.
- `archive/legacy/integration-verified-20261016` at `87b68543` — archived linked worktree at `archive/legacy/xray-integration-verified-20261016`, retaining its untracked `scripts/scene-render/render.html`.
- `archive/legacy/claude-dxf-view-hookup` at `2ddccfc7` — archived linked worktree at `archive/legacy/xray-recovery-claude-port`, retaining its untracked `scripts/scene-render/render.html`.
- `archive/legacy/integration-trial-20261016` at `bfffb899` — archived branch; its checkout has been removed.

The trial branch keeps its 64 commits beyond legacy `main`. Before removal, its checkout was clean. Its 43,408 ignored files were `node_modules` (43,092), `.vercel` build output (246), and Python test/bytecode caches under `engine` (70). I renamed the branch under `archive/legacy/` and removed the trial checkout; the complete committed history remains reachable. No remote branch changed.

The two archived untracked `render.html` files have the same SHA-256: `7DDC0DCC58B758FFB9963A59EE4A84B00BD04C072B23454CB792F6FBA53DA924`. Both remain with their original worktrees. Those trees also retain their ignored local build/proof data.

## Other X-Ray references and folders

### Branch refs in the checked repositories

| Repository | Local branches | Remote-tracking refs |
| --- | --- | --- |
| Canonical `C:\repos\xray-engine` | `codex/automatic-live-plan-trace-20261017`; `claude/scene-render-3js-20261017` | `github/HEAD` → `github/claude/scene-render-3js-20261017`; `github/claude/scene-render-3js-20261017`; `github/codex/automatic-live-plan-trace-20261017`; `github/codex/xray-ledger-completion-20261018` |
| Proof clone `C:\repos\xray-engine-proof` | `codex/automatic-live-plan-trace-20261017` | `origin/HEAD` → `origin/codex/automatic-live-plan-trace-20261017`; `origin/claude/scene-render-3js-20261017`; `origin/codex/automatic-live-plan-trace-20261017` |
| Standalone ledger clone `az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018` | `github/claude/scene-render-3js-20261017`; `github/codex/xray-ledger-completion-20261018` |
| Legacy `xray-app` repository | `main`; `integration/verified-20261016`; `claude/dxf-view-hookup`; `archive/legacy/integration-trial-20261016` | None in this clone |

Configured remote destinations: canonical `github` and the ledger clone's `github` both point to `affordablefencinggc/xray-by-looplet-claude-work`; canonical `origin` points to the local bare mirror below. The proof clone's `origin` points to `C:\repos\xray-engine`. Legacy `xray-app` `origin` and the bare mirror's `origin` point to `affordablefencinggc/xray-by-looplet`.

The local bare mirror at `C:\Users\danie\Documents\Codex\2026-09-29\ple\work\mirrors\xray-by-looplet.git` has these heads: `main` (`ee4372e4`), `codex/automatic-live-plan-trace-20261017` (`2197407e`), `claude/scene-render-3js-20261017` (`5ae17507`), `feat/architect-cad-engine` (`64773563`), `feat/closeout-sc09-remainder` (`69a2b5b9`), `feat/model-wireframe-navigation` (`3e422f00`), and `feat/v1-production-ready` (`6803da9d`). The bare repository's `HEAD` points to its local `main` at `ee4372e4`. These are legacy mirror refs; no code was copied from them.

### Live GitHub branch heads

Read-only `git ls-remote` returned three branch heads for the active work repository `affordablefencinggc/xray-by-looplet-claude-work`: `claude/scene-render-3js-20261017` (`e9de1bfd`), `codex/automatic-live-plan-trace-20261017` (`04f96777`), and `codex/xray-ledger-completion-20261018` (`0af25991`). Those match the canonical checkout's current `github/*` tracking refs. The live remote `HEAD` points to `claude/scene-render-3js-20261017`.

For the older public repository `affordablefencinggc/xray-by-looplet`, live GitHub advertises `codex/takeover-wardoo-plan-trace` (`933c42c6`), `feat/architect-cad-engine` (`64773563`), `feat/closeout-sc09-remainder` (`69a2b5b9`), `feat/model-wireframe-navigation` (`3e422f00`), `feat/v1-production-ready` (`6803da9d`), `main` (`be29918a`), and `recovery/full-studio-20261011` (`cbd1d45e`). The live remote `HEAD` points to `main`.

The other X-Ray repository you previously named, `danielsivyer4567/xray-by-looplet`, is a separate GitHub fork. Its live heads are `bench/electrical-real-plans` (`a5089b6c`), `feat/assemblies` (`40837b6b`), `feat/xray-human-adjusted-tier` (`2f105ace`), and `main` (`6017c8ff`); its live `HEAD` points to `main`. No checkout with that remote URL appeared in the scanned local roots, so these remain remote-only refs in this inventory.

The legacy `xray-app` clone has no remote-tracking refs. Its local `main` (`3e0d027e`) differs from live GitHub `main` (`be29918a`); its archived integration, DXF-hookup, and trial branches are not among the live remote heads. Keep these local lines distinct from GitHub's current branch list.

The local bare mirror is stale against that older GitHub repository: its four `feat/*` heads match, its `main` hash differs, and it retains local-only `codex/automatic-live-plan-trace-20261017` and `claude/scene-render-3js-20261017` heads while GitHub has `codex/takeover-wardoo-plan-trace` and `recovery/full-studio-20261011` that the mirror does not. Keep the bare mirror unchanged until those history lines are deliberately reconciled; no remote branch was changed.

The canonical and Claude branches share merge base `df750711`: canonical has 132 commits beyond it and Claude has 42. The standalone ledger line has 48 commits beyond the same base. The proof clone's `e3bab28d` tip is three commits behind canonical and has no unique commits; its complete checkout remains under `C:\repos\xray-engine-proof-archive-20261020`. The archived legacy integration and DXF-hookup tips are reachable from canonical. The trial branch has 64 commits not reachable from the legacy checkout's local `main` at `3e0d027e`; it remains available under the archive ref.

`C:\repos\xray-engine\xray-engine` is a nested source snapshot, not an independent Git checkout: Git resolves it to the parent `C:\repos\xray-engine`. It remains untouched. `C:\repos\xray-engine-proof-archive-20261019`, `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app-backup-pre-git`, and `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-evidence` are non-Git archives and also remain untouched.

## Cleanup outcome

- Retired the clean trial working copy and renamed its branch under `archive/legacy/`; the 64 unique commits remain available as archived local history.
- Moved the integrated legacy verification and DXF-hookup worktrees intact under `az-web-bundle-r2/archive/legacy/` and renamed their local branch refs into `archive/legacy/`. Their working files, ignored data, and identical untracked render artifacts remain in place inside those archived trees. The legacy worktree list contains `xray-app` plus those two clearly named archived worktrees; the canonical repo still has its root and Claude worktree.
- The Claude, ledger, verified and recovery lines contain unique history, dirty edits, untracked artifacts, or ignored local proof/build data; they remain preserved. The proof clone was moved to its dated archive intact and was not deleted.
- Later cleanup archived `C:\repos\xray-engine-proof` intact as `C:\repos\xray-engine-proof-archive-20261020`: its tip is already an ancestor of canonical, its tracked changes disappear under `--ignore-space-at-eol`, and no ignored/untracked content or submodules were present. No branch or commit was deleted.
- The trial checkout and its rebuildable dependency/build/cache files were removed. No checkout contents, stash, backup, Git commit, or remote branch were deleted, reset, merged, pushed, or rewritten in this pass. The local trial, verification, and DXF-hookup branch refs are archived; no remote branch changed.
- `git worktree prune --dry-run --verbose` on the canonical repo found no stale worktree registration. No A–Z status changed.
- `git remote prune github --dry-run` found no stale remote-tracking refs; the actual prune removed none.
- Continue all active X-Ray work from `C:\repos\xray-engine` on `codex/automatic-live-plan-trace-20261017`.
