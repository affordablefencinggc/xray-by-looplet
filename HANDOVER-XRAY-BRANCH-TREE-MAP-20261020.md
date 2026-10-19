# X-Ray branch and checkout map — reconciled 2026-10-20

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
