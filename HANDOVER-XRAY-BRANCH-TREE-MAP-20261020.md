# X-Ray branch and checkout map — 2026-10-20

I checked the current X-Ray repositories, their local and live remote branches, worktrees, dirty-file counts, and the app process serving port 8080. No branch or checkout was deleted, reset, merged, pushed, or pruned during this check. Existing dirty work remains intact.

## Canonical app

Use C:\repos\xray-engine on codex/automatic-live-plan-trace-20261017. It is the checkout serving the current app at http://localhost:8080. At the audit point, HEAD was 16eb0b9682aa212b2a9015e9678987ca7f19ca1e; it was 76 commits ahead and 0 behind its live GitHub branch at 04f967772aedfe67d26f14e66217fd863d07ea61. The current working tree has 3 modified tracked files, 2,748 untracked paths, and 0 staged paths. They were left untouched.

The live GitHub remote currently reports three branch heads: codex/automatic-live-plan-trace-20261017, claude/scene-render-3js-20261017, and codex/xray-ledger-completion-20261018. No other branch heads were returned by the direct remote query.

## Claude and ledger work

- The linked claude/scene-render-3js-20261017 checkout is at e9de1bfd3362ca52e7631a5f86dafe7d7a2fac4f. It has 42 patch-unique commits compared with the canonical branch and 48 dirty paths (32 modified tracked, 16 untracked). Preserve the checkout and its changes.
- The separate xray-claude-standalone repository is on codex/xray-ledger-completion-20261018 at 0af2599191d65bc543687295875ead9dc44ddd34, matching its live remote branch. It extends the Claude tip by 6 commits that are not in the canonical branch and has 218 dirty paths (49 modified tracked, 169 untracked). Preserve it and its changes.
- Git safety refs also retain Claude recovery work: a stash at 47fa5fd5, a Cline checkpoint at 22eb03c0, and two Codex turn-diff tree snapshots. The stash and Cline checkpoint each protect three commits not reachable from canonical HEAD. Preserve these refs.

## Older integration repository

The separate xray-app repository has four registered worktrees and four local branches:

- main at 3e0d027e: clean.
- integration/trial-20261016 at bfffb899: clean, with 64 commits beyond that repository's main; this history is not in the canonical branch. Preserve it.
- integration/verified-20261016 at 87b68543: one untracked scripts/scene-render/render.html.
- claude/dxf-view-hookup at 2ddccfc7: one untracked scripts/scene-render/render.html.

The two untracked HTML files have the same SHA-256. The verified and DXF commit histories are already reachable from the canonical branch. Keep both files for now because their intended home has not been established. Both Git repositories report no stale worktree registrations.

## Redundant nested checkout candidate

C:\repos\xray-engine\xray-engine is clean at d011b4cf376060c0e436395a29ec0b39a29d533b, an ancestor 25 commits behind canonical HEAD, with no nested-only commits. Its 12 ref tips are present in canonical Git objects. It uses the canonical object store through Git alternates, has no ignored or untracked files, and is not serving the app. This is the only clearly redundant checkout candidate. A recursive removal attempt was blocked by command safety policy; no alternate deletion method was tried, and the checkout remains in place.

## Other related folders

xray-app-backup-pre-git, xray-recovery-evidence, and C:\repos\xray-engine-proof-archive-20261019 are non-Git folders. They were left untouched and their contents were not inspected; the recovery-evidence folder is about 7 GB. They are not classified as duplicates.

## Cleanup disposition

There are no stale registered worktrees or stale non-nested branch names in the checked Git repositories. The nested checkout local branch duplicates canonical history but remains attached to that checkout, which is the only clear removal candidate; its deletion attempt was blocked. The other branch refs are active, dirty, unique, or required base/default refs. No branch or checkout deletion is currently safe under the identified safety boundary. No cleanup touched the current 3 modified files or 2,748 untracked paths, the Claude dirty work, the standalone dirty work, or the older integration artifacts.

The A–Z requirement count and status were not changed by this inventory.
