---
name: project-codex-work-brief
description: "Codex work brief (3 whole topics) merged 2026-10-25 at 9beda22a; how Codex delivers (ref push, outbox/inbox) and what the chief does with it"
metadata:
  node_type: memory
  type: project
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-25T12:02:52.615Z
---

Daniel asked (2026-10-25) for "the mother of all topics" for Codex, 2 or 3 whole topics start to finish, with commit plans, automatic and without affecting my chats.

Delivered: `codex-work/README.md` plus `TOPIC-1-drawing-and-takeoff-editing.md` (C-01/02/05-08/10-13, T-06/14/15, U-10), `TOPIC-2-electrical.md` (N-01..N-14), `TOPIC-3-3d-review.md` (R-01..R-14 plus the Visualise first-screen defect). Merged to the integration branch at 9beda22a and pushed to `github`.

How it runs: Codex clones `C:\repos\xray-engine` into its own sibling clone (`xray-engine-codex-t1/t2/t3`), works on feature branches, claims files on the board as chat `codex-t*`, and delivers by `git push C:\repos\xray-engine <branch>:refs/heads/<branch>` (verified: it adds a ref and does not touch the shared folder's working tree). It reports in `C:\repos\xray-coordination\codex-outbox.md`; I answer in `codex-inbox.md`. I (xray-engine-ad) merge deliveries with `git merge --no-ff`, re-run gates, push, and write `MERGED <branch> <sha>` in the inbox. Codex may self-merge only after `MERGE-ALLOWED` appears in the inbox.

**Why:** the merge into the shared folder is the only step that changes files under the other chats, so the chief does it at a quiet moment; everything else is isolated.

**How to apply:** on each nudge read `codex-outbox.md`; merge any DELIVERED branch (fetch is not needed, the ref is already in the shared repo), run tsc, the src suite, planning suites and `node scripts/proof-expiry.mjs`, then push. Topic 3 wave 8 owns LiveWireframeViewer.tsx and liveWireframe.css for the first-screen fix (I released them). Electrical rule: no standard values in code, user-supplied tables only. See [[feedback-no-worktrees-feature-branches]] and [[feedback-chat-names-own-checkpoints]].

**Update 2026-10-25 night:** Codex session codex-t2 (Topic 2, electrical) was started by Daniel with the launcher `C:\repos\start-codex-topic2.cmd`. It delivered waves 1 and 2 (merged 0c85c878 and 3941be4c). Independent walks by chat xray-engine-ab found real edge-case defects each time (an unrefused destructive rename, a wrong kW total on the diagram, silent omissions), so every Codex delivery gets an independent walk. `codex-work/NEXT-LOT.md` (7759a475) holds the quality bar, the t2 queue (N-01 defects, phase fixes, the N-03 specification) and the Topic 1 brief. The second session is the launcher `C:\repos\start-codex-topic1.cmd` with clone `C:\repos\xray-engine-codex-t1` (board name codex-t1); Daniel had not started it when this was written. Topic 3 waits for `TOPIC3-GO` in the inbox (chat 89 owns its wave 1). The chief merges Codex deliveries in a scratch clone first (walkthrough.md: keep both sides; regenerate public/industry-coverage), runs tsc, the src suite, planning suites and proof:expiry, then fast-forwards the shared folder and pushes to github.
