# X-Ray branch and checkout map — reconciled 2026-10-20

## Current reconciliation — 2026-10-20 09:36 Australia/Brisbane

This is the latest verified branch/tree state. Older snapshots below are kept as history and must not be used as current counts.

### Active checkout

- Canonical app checkout: `C:\repos\xray-engine`.
- Active branch: `codex/automatic-live-plan-trace-20261017`, HEAD `2eeffff61f7cd48974b0f387e3e0e026cdd772e6` (`xray-branch-tree-refresh-20261020`).
- Its configured upstream is `github/codex/automatic-live-plan-trace-20261017`, at `04f967772aedfe67d26f14e66217fd863d07ea61`: **82 local commits ahead, 0 behind**. The app server PID `58748` is still running from this checkout on port 8080.
- The canonical tree is intentionally left untouched: **3 tracked edits, 2,747 untracked paths, 52,546 ignored files**. This includes working ledgers and extensive proof artifacts; nothing in that dirty set was staged, reset, or cleaned during this reconciliation.

### Branches and their destinations

- The canonical checkout has two local branches, both active in registered worktrees: the Codex branch above and `claude/scene-render-3js-20261017` at `e9de1bfd3362ca52e7631a5f86dafe7d7a2fac4f`.
- `github` points to the private `affordablefencinggc/xray-by-looplet-claude-work` repo. Its three live GitHub heads are Claude scene `e9de1bfd`, Codex live trace `04f96777`, and Codex ledger `0af25991`.
- `origin` in the canonical checkout is a **local bare mirror** at `C:\Users\danie\Documents\Codex\2026-09-29\ple\work\mirrors\xray-by-looplet.git`, representing the separate older `affordablefencinggc/xray-by-looplet` history. The same-named refs are not interchangeable: in that mirror, `codex/automatic-live-plan-trace-20261017` is `2197407e`, and `claude/scene-render-3js-20261017` is `5ae17507`. The mirror also retains four diverged `feat/*` refs, each one commit ahead and one behind `main`. This was a metadata-only inspection; no code was copied from that repo.
- `github/codex/xray-ledger-completion-20261018` is `0af25991`. It is a separate line with **48 commits not in the canonical branch**; preserve it.
- Current canonical-vs-Claude history is **128 canonical-only / 42 Claude-only** commits. Both lines contain unique commits and unfinished work; preserve both.
- Dry-run prune checks reported no stale remote-tracking refs or stale registered worktrees in the canonical and legacy parent repositories. No remote branch is safe to classify as stale based on the evidence collected.

### Checkout disposition

| Checkout | Branch / HEAD | Working tree | Action |
| --- | --- | --- | --- |
| `C:\repos\xray-engine` | Codex live trace / `2eeffff6` | 3 tracked edits, 2,747 untracked, 52,546 ignored | Keep as canonical and preserve the running app. |
| `az-web-bundle-r2\xray-scene-render-claude` | Claude scene / `e9de1bfd` | 32 tracked edits, 16 untracked, 43,571 ignored | Keep; active registered worktree with unique local edits. |
| `az-web-bundle-r2\xray-claude-standalone` | Codex ledger / `0af25991` | 49 tracked edits, 169 untracked, 43,382 ignored | Keep; separate checkout with unique branch and dirty work. |
| `az-web-bundle-r2\xray-app` | legacy `main` / `3e0d027e` | clean tracked/untracked; 35,821 ignored | Keep as parent of legacy integration worktrees. |
| `az-web-bundle-r2\xray-integration-trial` | `integration/trial-20261016` / `bfffb899` | clean tracked/untracked; 43,408 ignored | Keep; unique integration history not present in canonical objects. |
| `az-web-bundle-r2\xray-integration-verified-20261016` | `integration/verified-20261016` / `87b68543` | one untracked `render.html`; 43,129 ignored | Keep until the matching unresolved artifact is assigned. |
| `az-web-bundle-r2\xray-recovery-claude-port` | `claude/dxf-view-hookup` / `2ddccfc7` | one untracked `render.html`; 44,141 ignored | Keep until the matching unresolved artifact is assigned. |
| `C:\repos\xray-engine\xray-engine` | Codex live trace / `d011b4cf` | clean; no untracked or ignored files | Redundant nested clone, 31 commits behind canonical and no unique commits. Removal was blocked by the command safety policy; it remains intact, and no alternate deletion method was used. |

The two unresolved `render.html` files still have the same SHA-256, `7DDC0DCC58B758FFB9963A59EE4A84B00BD04C072B23454CB792F6FBA53DA924`; preserve both until their intended destination is known. `C:\repos\xray-engine-proof-archive-20261019` and the older `C:\repos\recovery` bundle folder are archives, not working checkouts; they were left untouched. The `C:\repos\_recovery-live-functions-20260925` folders are separate Looplet projects and out of X-Ray cleanup scope.

### Cleanup result

The local branch/worktree picture is now reconciled, but the repository is **not fully clean**: dirty/unique work remains in the active checkouts, and the redundant nested clone could not be removed because the deletion command was blocked. No stale refs were found to prune. No branches, worktrees, user files, archives, remote heads, or A–Z status were deleted, rewritten, merged, pushed, or modified. The active app stayed running.

## Historical refresh — 2026-10-20 09:28 Australia/Brisbane

This was the snapshot at 09:28; the current facts are in the reconciliation above.

### Canonical checkout and active branches

- `C:\repos\xray-engine` is the canonical app checkout and the source of the live app on port 8080 (PID 58748; the process command line runs Vite from this path).
- Current branch: `codex/automatic-live-plan-trace-20261017`, HEAD `812d9f3bc7f613408b369492e96afc4a8b9c3a4d` (`crosswalk-extension-scope-tests-20261020`). Its configured private GitHub upstream is `04f967772aedfe67d26f14e66217fd863d07ea61`: **81 commits ahead, 0 behind**. It has not been pushed.
- Canonical working tree: 3 modified tracked files (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and 2,747 untracked paths; 52,546 ignored files are present. These local files were preserved. The large proof collection is not disposable build output.
- The canonical repository has two local branches and two registered worktrees: the active Codex branch above and `claude/scene-render-3js-20261017` at `e9de1bfd`. Both branch pointers are in use.
- Private GitHub currently advertises three heads: Claude scene `e9de1bfd`, Codex live trace `04f96777`, and Codex ledger `0af25991`. Dry-run remote-prune checks on canonical `github` and `origin`, standalone-ledger `github`, legacy `origin`, and nested-clone `origin` found **no stale remote-tracking refs**. Dry-run worktree-prune checks on canonical and legacy repositories found **no stale worktree registrations**.
- Current history comparisons are 127 canonical-only commits and 42 Claude-only commits; canonical-to-ledger is 127 canonical-only and 48 ledger-only commits. Both are divergent work lines with unfinished local changes; neither should be merged or removed as housekeeping.

### Other X-Ray checkouts and why they stay

| Checkout | Current branch / HEAD | Working tree | Disposition |
| --- | --- | --- | --- |
| `az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017` / `e9de1bfd` | 32 tracked edits, 16 untracked paths; 43,571 ignored files | Keep: dirty Claude worktree; upstream tip matches, but local edits are unfinished. |
| `az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018` / `0af25991` | 49 tracked edits, 169 untracked paths; 43,382 ignored files | Keep: separate dirty ledger checkout; branch tip matches its upstream. |
| `az-web-bundle-r2\xray-app` | `main` / `3e0d027e` | Clean; 35,821 ignored files | Keep as parent repository for the legacy worktrees. |
| `az-web-bundle-r2\xray-integration-trial` | `integration/trial-20261016` / `bfffb899` | Clean; 43,408 ignored files | Keep: 64 commits beyond legacy `main`; its tip is not in the canonical repository’s Git objects. |
| `az-web-bundle-r2\xray-integration-verified-20261016` | `integration/verified-20261016` / `87b68543` | One untracked `scripts/scene-render/render.html`; 43,129 ignored files | Keep: branch history is an ancestor of canonical; preserve the unresolved artifact. |
| `az-web-bundle-r2\xray-recovery-claude-port` | `claude/dxf-view-hookup` / `2ddccfc7` | One untracked `scripts/scene-render/render.html` | Keep: branch history is an ancestor of canonical; preserve the unresolved artifact. |
| `C:\repos\xray-engine\xray-engine` | `codex/automatic-live-plan-trace-20261017` / `d011b4cf` | Clean; no untracked or ignored files | Redundant nested clone: 0 commits unique to it, 30 canonical-only commits. A deletion command was blocked by policy during this refresh, so it remains in place and excluded from the parent checkout’s status. I stopped without trying another deletion method. |

The two untracked `render.html` files still have the same SHA-256, `7DDC0DCC58B758FFB9963A59EE4A84B00BD04C072B23454CB792F6FBA53DA924`; their intended destination is still unknown, so both remain untouched. `xray-app-backup-pre-git`, `xray-recovery-evidence`, and `C:\repos\xray-engine-proof-archive-20261019` are non-Git archive folders; they remain untouched and have not been re-audited.

### Cleanup decision

There are no stale worktree registrations or remote-tracking references to prune in the repositories checked. No work-bearing branch, checkout, or untracked artifact was deleted, reset, merged, or pushed. The only confirmed redundant tree is the nested clean clone listed above, but its physical deletion remains blocked by the command policy. The canonical line, Claude tree, ledger tree, legacy integration trial, and two unresolved scene-render artifacts are preserved. No A–Z status was changed by this refresh.

This is a read-only inventory of branch heads and checkout state, plus two narrowly scoped local cleanups. The inventory was measured from the canonical checkout at `ca71db1a83218b478358ec5636765ee7ab9e169a`; this handover update will itself add a documentation-only commit afterward.

## The checkout currently serving the app

- **Canonical working copy:** `C:\repos\xray-engine`
- **Branch:** `codex/automatic-live-plan-trace-20261017`
- **Measured HEAD:** `ca71db1a83218b478358ec5636765ee7ab9e169a`
- **Local progress:** 79 commits ahead of its configured GitHub branch, 0 behind. No push was performed.
- **Local server:** port 8080 is running from this checkout (PID 58748).
- **Dirty work preserved:** 3 modified tracked files (`LEDGER.json`, `LEDGER.md`, `proof/master-plan.json`) and 2,747 untracked paths: 2,745 under `proof/`, plus `0` and `eng.traineddata`. None were staged, edited, or cleaned by this inventory.

## There are two different remotes called by different names

This is the main source of branch confusion:

| Remote name in `C:\repos\xray-engine` | Actual destination | Remote default | Current heads |
| --- | --- | --- | --- |
| `github` | `affordablefencinggc/xray-by-looplet-claude-work` (private work repo) | `claude/scene-render-3js-20261017` | Claude scene `e9de1bfd`; Codex live trace `04f96777`; Codex ledger `0af25991` |
| `origin` | Local bare mirror at `C:\Users\danie\Documents\Codex\2026-09-29\ple\work\mirrors\xray-by-looplet.git`, which itself points to `affordablefencinggc/xray-by-looplet` | `main` at `ee4372e4` | Seven heads listed below |

The `origin` branch named `codex/automatic-live-plan-trace-20261017` is at `2197407e` and is an ancestor of the current checkout; it is 61 commits behind the measured canonical HEAD. The same-named Claude branch differs between these two remotes (`5ae17507` in the old-repo mirror versus `e9de1bfd` in the private work repo). Do not treat a matching branch name as proof that two refs are the same line.

The old `xray-by-looplet` mirror has these seven remote heads, all confirmed against GitHub with `git ls-remote`:

| Branch | Head | Relationship inside that repo |
| --- | --- | --- |
| `main` | `ee4372e4` | Default/base branch |
| `codex/automatic-live-plan-trace-20261017` | `2197407e` | 344 commits beyond `main`; ancestor of canonical working HEAD |
| `claude/scene-render-3js-20261017` | `5ae17507` | 150 commits beyond `main` |
| `feat/architect-cad-engine` | `64773563` | Diverges from `main` by one commit on each side |
| `feat/closeout-sc09-remainder` | `69a2b5b9` | Diverges from `main` by one commit on each side |
| `feat/model-wireframe-navigation` | `3e422f00` | Diverges from `main` by one commit on each side |
| `feat/v1-production-ready` | `6803da9d` | Diverges from `main` by one commit on each side |

These refs were inspected as metadata only. No code was copied from that repository. The private GitHub PR lookup returned a permissions/validation error, so PR association for that remote could not be verified. No remote branch was deleted.

## Checkout and worktree inventory

| Path | Branch / HEAD | Current state | Disposition |
| --- | --- | --- | --- |
| `C:\repos\xray-engine` | `codex/automatic-live-plan-trace-20261017`, `ca71db1a` at inventory time | 3 tracked edits, 2,747 untracked paths | Canonical app; keep active and preserve all dirty work |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017`, `e9de1bfd` | 32 tracked edits, 16 untracked paths; 42 commits absent from canonical, canonical has 125 commits absent from this branch | Attached worktree with unique work; preserve |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018`, `0af25991` | 49 tracked edits, 169 untracked paths; 48 commits absent from canonical, canonical has 125 absent from this branch | Separate ledger checkout with unique and dirty work; preserve |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app` | `main`, `3e0d027e` | Clean legacy base | Parent repository for the three registered worktrees below; preserve |
| `...\xray-integration-trial` | `integration/trial-20261016`, `bfffb899` | Clean; 64 commits beyond legacy `main`; tip not present in canonical Git objects | Unique integration history; preserve |
| `...\xray-integration-verified-20261016` | `integration/verified-20261016`, `87b68543` | One untracked `scripts/scene-render/render.html`; branch history reachable in canonical | Preserve until the unresolved artifact is placed or archived |
| `...\xray-recovery-claude-port` | `claude/dxf-view-hookup`, `2ddccfc7` | One untracked `scripts/scene-render/render.html`; branch history reachable in canonical | Preserve until the unresolved artifact is placed or archived |
| `C:\repos\xray-engine\xray-engine` | `codex/automatic-live-plan-trace-20261017`, `d011b4cf` | Clean separate clone; 27 commits behind canonical, no unique commits or ignored files | Redundant nested clone; retained because its prior removal was rejected by command-safety policy |

The canonical repository has two registered worktrees: itself and the Claude scene-render checkout. The legacy `xray-app` repository has four: its clean `main` plus the three paths shown above. `git worktree prune --dry-run --verbose` reported no stale worktree metadata in either repository.

The two untracked `render.html` files have the same SHA-256, `7DDC0DCC58B758FFB9963A59EE4A84B00BD04C072B23454CB792F6FBA53DA924`. Neither copy was moved or deleted because its intended home is not established.

## Cleanup performed

1. Removed eight stale remote-tracking refs from the redundant nested clone; its remaining tracking refs point to current canonical/Claude heads.
2. Removed the unattached local `claude/scene-render-3js-20261017` pointer from the standalone ledger clone after verifying it exactly matched that clone's `github/claude/scene-render-3js-20261017` ref (`0` local-only and `0` upstream-only commits). The GitHub branch and the separate dirty Claude worktree remain.
3. Added `/xray-engine/` to the canonical checkout's local `.git/info/exclude`. This keeps the nested Git clone out of parent status and prevents accidental staging; it does not remove or modify the nested clone.

## What remains and what did not change

- The only checkout proven redundant is the clean nested clone at `C:\repos\xray-engine\xray-engine`. Its physical removal was rejected by command-safety policy in the earlier attempt. I did not use another command or tool to bypass that block.
- `xray-app-backup-pre-git`, `xray-recovery-evidence`, and `C:\repos\xray-engine-proof-archive-20261019` are non-Git folders. They remain untouched; their contents were not re-audited here.
- No work-bearing branch or checkout was reset, merged, pushed, or deleted. No A–Z status changed.
- The Claude and ledger refs contain unique committed history or active dirty work. The current Codex GitHub ref is the published upstream point for the active local branch. No remote ref was classified as stale; the private repo's PR lookup could not be verified.
