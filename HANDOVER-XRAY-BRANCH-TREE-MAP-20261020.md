# X-Ray branch and checkout map — 2026-10-20

This is the refreshed inventory for `C:\repos\xray-engine`. The branch and tree cleanup is only partly complete: I identified one redundant nested checkout, but the environment blocked its removal. No alternate deletion method was tried. All work-bearing branches and trees remain preserved.

## The app that is running

- Canonical checkout: `C:\repos\xray-engine`
- Branch: `codex/automatic-live-plan-trace-20261017`
- HEAD: `63c66ab8482fbb88fcb11ff2b86db005906f9541` (`checkpoint: xray-branch-tree-current-map-20261020`)
- The local branch is 77 commits ahead and 0 behind its GitHub branch at `04f967772aedfe67d26f14e66217fd863d07ea61`.
- Port 8080 is served by PID 58748 from this checkout.
- Current tree: 3 modified tracked files, 545 untracked entries, 0 staged. They were not staged, altered, or cleaned.
- The GitHub repository has three branch heads: the canonical Codex branch, Claude's scene-render branch, and the standalone ledger branch.

## Work-bearing checkouts to preserve

| Checkout | Branch / HEAD | Current state | Why it stays |
| --- | --- | --- | --- |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017`, `e9de1bfd3362ca52e7631a5f86dafe7d7a2fac4f` | 34 dirty entries; branch has 42 commits not in canonical HEAD, while canonical has 123 commits not in it | Contains unique committed and uncommitted work |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-claude-standalone` | `codex/xray-ledger-completion-20261018`, `0af2599191d65bc543687295875ead9dc44ddd34` | Matches its GitHub branch; 69 dirty entries; 48 commits not in canonical HEAD; 6 commits beyond the Claude tip | Contains unique commits and uncommitted work |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-app` | `main`, `3e0d027eafc4abd7d8976e2df6f16d7c98b7aaa7` | Clean | Legacy base and parent for its registered worktrees |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-integration-trial` | `integration/trial-20261016`, `bfffb89914df1510111a248e66dac2af5edc6752` | Clean; 64 commits beyond the legacy repository's `main`; branch tip is not present in canonical Git objects | Unique integration history; preserve |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-integration-verified-20261016` | `integration/verified-20261016`, `87b685431458b6e061c35d74a04e3ea38d35b078` | One untracked `scripts/scene-render/render.html` | Branch history is reachable in canonical; artifact is still unresolved |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-recovery-claude-port` | `claude/dxf-view-hookup`, `2ddccfc79b1dc232c6d67a4de63d8918cc2c63b0` | One untracked `scripts/scene-render/render.html` | Branch history is reachable in canonical; artifact is still unresolved |

The two untracked `render.html` files have the same SHA-256 (`7DDC0DCC58B758FFB9963A59EE4A84B00BD04C072B23454CB792F6FBA53DA924`). They are not deleted or moved because their intended home has not been established.

## Redundant nested checkout candidate — still present

`C:\repos\xray-engine\xray-engine` is a separate clean clone at `d011b4cf376060c0e436395a29ec0b39a29d533b`. It has one local branch, is 26 commits behind canonical HEAD, has no commits unique to it, and has no tracked changes, untracked files, ignored entries, submodules, or running processes using its path. Its history is already reachable from the canonical checkout. It is the only checkout identified as redundant.

I attempted to remove this exact nested path after verifying those conditions. The command was rejected by the environment's command-safety policy. The checkout therefore remains. I did not try a different command or tool to get around that block.

## Recovery refs and folders

- Preserve the stash ref `47fa5fd5`, the Cline checkpoint `22eb03c0`, and the two Codex turn-diff checkpoint refs (`4c4c22fd`, `b40ba59f`). They are recovery data, not stale branch names.
- `xray-app-backup-pre-git`, `xray-recovery-evidence`, and `C:\repos\xray-engine-proof-archive-20261019` are non-Git folders. Their contents were not inspected or removed; `xray-recovery-evidence` was previously measured at about 7 GB.
- Dry-run pruning found no stale registered worktrees in the canonical or legacy `xray-app` repositories.

## Cleanup result

No branch was deleted, reset, merged, pushed, or pruned. The nested clone remains because removal was blocked. The other checkouts contain distinct histories, current changes, or unresolved artifacts, so deleting them would risk losing work. The canonical dirty files and proof artifacts remain untouched. No A–Z requirement status was changed.
