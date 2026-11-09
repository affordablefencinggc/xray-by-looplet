# X-Ray by Looplet - A-Z verification handover

STATE AT 2026-10-27 21:40 (chief chat xray-engine-ad). READ THIS BLOCK FIRST: everything below it was written on 2026-10-22 and is out of date (D-15 is verified, for one).
- 21:40: Daniel asked for maximum force, so the chief runs SEVEN workers, each in its own clone C:/repos/xray-engine-w-<name> on its own feature branch and port (8121 up), claiming on the board and delivering branches the chief gates and merges (brief: C:/repos/xray-coordination/agent-brief-common.md; Daniel approved `npm ci` in those clones at about 21:12, nothing else): w-lifecycle (B-03 B-08 B-14 Z-10), w-storage (B-12 B-13 Q-12), w-assistant (X-10 X-11 X-12 X-14 Z-08), w-ux (U-09 U-02 U-13 U-11 U-01), w-quality (Q-04 Q-07 Q-10 Q-02), w-plan (Topic 4 openings from what is drawn), w-editor (C-12 C-13 T-05 T-08 D-12, then Topic 1; a separate Claude session, xray-engine-36). Workers never touch the register, public/industry-coverage, scripts/src-test-files.json, package.json or rows.mjs: the chief applies register wording and registers new test files at merge.
- 21:40: Codex A's feature/electrical-loops (N-09 to N-13) is merged (5650618e); its own gate had been red only because its clone was behind integration. Codex B (feature/t7-recorded-views, recorded views R-07/R-08) holds PROFESSIONAL-A-Z-CHECKLIST.md and public/industry-coverage on the board: check the board before touching either.
- 21:40: `node scripts/proof-expiry.mjs --register` (Z-12) judges every ticked row from the code commit and files its register text names. On 5650618e: of 57 ticked rows 15 are current (pricing-rows pins), 16 EXPIRED (a listed file changed since the proof commit: C-04 C-09 E-03 H-06 H-07 H-08 H-10 H-11 H-13 Q-01 T-04 T-07 T-12 D-04 D-14 D-15) and 25 name no code commit so nothing can expire them. The headline of 57 verified is a ceiling. Report only; re-proving or putting those back to partial is Daniel's call (the standing gate is unchanged).
- Integration: codex/automatic-live-plan-trace-20261017, pushed to github; `git log --first-parent -8` lists the chief's latest merges (R-02 re-proof 6e888ee9, the opening-schedule reader 4d26f397, then Topic 3 wave 8: the reading's notes under the 3D model). Verified rows: 57 of 375 (see the countdown in CLAUDE.md). Topic 3 wave 8 (Visualise first screen) is DONE by the chief; Codex B starts at wave 4.
- `node scripts/proof-expiry.mjs` is CLEAN for verified rows: 15 verified, 15 current, 0 expired, 0 unpinned. R-01 (c48ba8f2) and R-02 (8f222c93) were re-proved and pinned on 2026-10-27 (branches feature/reprove-r01 and feature/reprove-r02, merged as 8f222c93 and 6e888ee9). Run it before EVERY push or merge that touches src/studio; the recipe is in the chief's memory note reference-reproving-expired-rows.md.
  - R-02 scope note: the R-02 harness no longer runs the bundled Ruffles reconstruction (not an approved synthetic fixture). The steps file and the register row say the Ruffles fly and walk-refusal claims rest on the earlier run at 9e76fe5a; the four ruffles-reconstruction captures under runs/ are stale leftovers from it.
  - Nine partial rows are stale (R-07, R-08, R-14 from the viewer changes; X-07, U-05, U-06, Z-09, C-12, T-05 from the architect changes). They still say partial, so they are honest, only out of date. R-07 and R-08 share one package (proof/growth/2026-10-25-r08-record-restore): pin them together.
  - The chief's claim on the register and coverage is released. codex-t2 (Codex A, branch feature/electrical-loops, N-13) delivers N-09 to N-11 and N-13 next; codex-b (Codex B) holds ORDER-4 (Topic 3, waves 8, 4, 2, 3, then T7 and the rest) in C:/repos/xray-coordination/CODEX-B.md and has not started; its board claim on the R-02 package is stale and should be released.
- Codex: codex-t2 (Codex A) went quiet from 22:28 on 26 Oct and committed again at 16:55 on 27 Oct (N-09 controls I/O schedule, H0 only; none of it is merged). codex-b (Codex B) has not written since 22:36 on 26 Oct and now holds ORDER-4. Codex B's feature/editing-escape-select (T5, U-06, R-02 picker fit) was merged by the chief as d041232d without a delivery note, after checking its evidence files and the gates on the merged result.
- Topic 4 (PDF plan to 3D) is the chief's. What was done on 26 and 27 Oct is in proof/growth/2026-10-26-plan-* and 2026-10-27-* (plan-orientation, viewer-material-refresh, plan-dimension-check, trace-axes-revision, outline-thinning, big-pdf). The 3D view of a traced plan used to be a mirror image of the drawing; fixed in 67b6b31e. The old black roof slope was a stale shader after transparent to solid; fixed in 85357d1d.
- Questions waiting for Daniel: may the chief edit the register while codex-t2 is idle; is "whole documents" about fence materials from a traced run; the path of the Nerang A100 PDF; the dependency upgrade (npm audit fix, package-lock.json only, not started); the roof fitted to the footprint (it changes the real plan's 4 roof faces guard number).

```
cd C:\repos\xray-engine
```

Continue the X-Ray by Looplet A-Z verification on C:\repos\xray-engine.

REPO STATE
- Branch: codex/automatic-live-plan-trace-20261017
- HEAD: the tip of this branch. The state below was measured on 2026-10-22 at f8acedde.
- Pushed and in sync with github/affordablefencinggc/xray-by-looplet-claude-work.git (fast-forward, no force). Remote tip == local HEAD.
- Working tree clean apart from the Vibe launch edit to .gitignore and the gitignored .vibe/ (run git restore -- .gitignore; Vibe's gate refuses it from inside a session).
- Dev preview: http://127.0.0.1:8080/ (npm run dev; restart it if it is not responding).

TOOLING (Vibe) - READ BEFORE LAUNCHING A SESSION HERE
- vibe is installed: C:\Users\danie\.local\share\vibe\versions\2.8.3\vibe.exe with the shim C:\Users\danie\.local\bin\vibe.cmd, and .local\bin is on the user PATH. "vibe --version" reports v2.8.3.
- ALWAYS start it from a terminal already in the repo: cd C:\repos\xray-engine then vibe. A session launched by double-clicking the exe (or from a shortcut or an IDE task) inherits C:\Windows\System32 as its working directory, and Vibe then takes that as its project root: every write outside it is refused and its own .vibe state dir hits EPERM. The symptom is a session that cannot write to the repo at all. Vibe's run\budget\<pid>.json records the root, so check it if a session looks stuck.
- Vibe rewrites the project .gitignore on every launch (it replaces the .vibe rule with its own block and appends .claude/). This repo tracks 13 files under .claude/, so run "git restore -- .gitignore" after a Vibe launch to drop that edit. The committed block is .vibe/, .codex/ and .superpowers/; .claude/ stays tracked on purpose.
- A Vibe session in this repo creates .vibe/ in the working tree (gitignored) and builds a ~475 MB index cache at .vibe/atlas/graph.json on first launch (also gitignored, but it is 475 MB of disk).

REGISTER STATE
- 19 verified / 90 partial / 19 checked of 375 rows; 109/375 state coverage; app completion 19/375 = 5.1%. Live countdown: node scripts/build-countdown.mjs (see CLAUDE.md).
- Verified rows: B-01, B-04, B-07, B-10, C-03, C-09, C-14, D-02, D-09, D-14, E-03, Q-01, Q-03, Q-14, T-01, T-09, T-10, T-13, X-02.
- Files: PROFESSIONAL-A-Z-CHECKLIST.md, planning/professional-coverage/validation.json (verifiedRequirements 19), planning/professional-coverage/audit-crosswalk.test.mjs (expects 19 checked rows), public/industry-coverage/* (regenerated).
- D-14 saved views closed: bde087ba -> b3202072 -> 6b187721. Verifier: node proof/growth/2026-10-21-d14-saved-views/verify.mjs

ROWS CLOSED THIS SESSION (H0 code/test -> H1 proof+tick -> H2 commit-pinned verifier)
- C-09 connected offset/trim/extend/fillet: bb796bd1 -> 3819ee27 -> c55f70d9. Verifier 19/19.
- E-03 old estimate reproduces against its original price book revision: 3f7a8a12 -> 5dfb78c7 -> 388c32fe. Verifier 17/17.
- Q-01 register traceability enforced by a fail-closed tool: 6bac7b47 -> 1d206c92 -> 9ffadb50. Verifier 16/16.
- Also: f6d6e4fe and c8aeacfc (made the C-09/E-03 verifier addendum-scope checks commit-scoped so later rows cannot break them), 94b0766d + 80a72e6d (archived 3205 previously untracked evidence files), f0d9a534 (committed the previously held-back register files).
- Verifiers: node proof/growth/2026-10-21-c09-connected-geometry/verify.mjs | .../2026-10-21-e03-price-book-revisions/verify.mjs | .../2026-10-21-q01-traceability/verify.mjs

GATES
- node --experimental-strip-types --test src/studio/pricing/priceBookRevision.test.ts src/studio/pricing/priceBooks.test.ts src/studio/pricing/quotePdf.test.ts   (21/21)
- node --experimental-strip-types --test src/studio/architect/architect.test.ts src/lib/architectAi.server.test.ts   (25/25)
- node --test --test-reporter=tap planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/industry-work/coordination.test.mjs   (34/34)
- node planning/professional-coverage/generate.mjs   (regenerates public/industry-coverage/*; it now FAILS CLOSED if a register row names a path that does not exist)
- npm run typecheck and npm run build   (both exit 0)

Q-01 GATE CONSEQUENCE (important when you tick a new row)
- Create the proof record file FIRST, then edit the row, then run generate.mjs, then commit the proof package. A checked row's code and evidence paths must exist AND be tracked by git, so the proof package must be committed before the "tracked" rule passes.
- The extractor takes the first path-looking token per row, so never write a non-existent path in a row (it becomes a pointer and fails the gate).

STANDING RULES (still in force)
- Never: git add . / -A / clean / reset --hard / restore . / rebase / merge / pull / force-push. Stage only explicit reviewed paths.
- Do not rewrite historical proof under proof/growth/2026-09-13-industry-agents/** or proof/growth/2026-09-10-tool-audit/**; annotate instead.
- Public proof uses synthetic fixtures only: no customer plans, addresses, customer-derived models, source documents or private imagery.
- Browser evidence only at desktop 1280x800 and tablet 834x1112; tablet interactions must use real pointer events, never tap; phone is out of scope. Inspect every capture before claiming it.
- Jev review is still pending: record it as pending, never claim approval.
- No new files with literal mojibake; keep new proof text ASCII.
- Do not claim broad completion, production readiness or repo-wide cleanliness without new evidence. Development-browser evidence only: no production/native/hardware claim.

KNOWN BLOCKERS / NOT CLOSABLE YET
- B-05 offline restart: the app-shell service worker exists (public/xray-sw.js, src/lib/offline-shell.ts, since 2026-10-29) and an offline restart opens the app when it is allowed; with no worker the same reload fails with net::ERR_INTERNET_DISCONNECTED (F-01 analysis, wave 143). Still open: no OS airplane-mode run, development server only, no production build or installed app.
- U-03: multi-monitor, hidden-grid and tablet gaps remain.
- B-11 needs a real forced mid-write termination; B-09/B-12/B-13 need per-module records or a clean machine; Q-11 needs a build reproduced from its recorded hashes; C-04, C-11, C-12 and the other gap rows need features, not proof.

NEXT ROW: D-15 "Visual and vector revision delta" (currently not-assessed)
- Code: src/studio/architect/revisionDelta.ts (compareDrawingRevisions, extractProjectModel), src/studio/architect/annotationDelta.ts.
- H0 DONE: 8be7b0c2 fixed false "Element geometry, placement, or specification modified" changes caused by object key order (canonicalJson compare) and added src/studio/architect/revisionDeltaIssues.test.ts (4 tests: two issued revisions with added/removed/changed elements, the quantity variance table, key-order, records unchanged). Registered in scripts/src-test-files.json. The key-order test fails on the pre-fix code. Logs: proof/growth/2026-10-22-d15-revision-delta/h0/ (174ab0c7).
- H1 TO DO: browser harness under proof/growth/2026-10-22-d15-revision-delta/ at desktop 1280x800 and tablet 834x1112 with real pointer events: issue revision A, edit, issue revision B, open the comparison, check the listed changes and variance rows, reload. Then steps/D-15.md, tick the row, validation.json and the crosswalk test to 20, regenerate the report, commit the proof.
- H2 TO DO: verify.mjs and verification.log pinning 8be7b0c2 and the proof commit, then push.
- State movements when D-15 lands: verified 19 -> 20, not-assessed 12 -> 11, coverage 109 -> 110 / 375, app completion 20/375 = 5.3%.

FALLBACK
- A hash-verified copy of the 3205 files that were untracked before the backup commits sits outside the repo at C:\Users\danie\AppData\Local\Temp\opencode\xray-untracked-backup-2026-10-21T12-45-47 (3206 files, 105.9 MB, backup-manifest.json with per-file sha256).

LAUNCH SCOPE (Daniel, 2026-10-22: "residential. commercial. architecture. engineering, electrical")
- Categories in scope: B C D E I P Q R T U X Z, plus F (construction), S (structural), H (HVAC, plumbing, fire), N (electrical). 208 rows left, about 112 days at 1.86 rows/day.
- Left out for now: A G J K L M O V W Y SO PH (148 rows). Prefer in-scope rows when picking the next one.
- Live clock: planning/whats-left.html (serve over http to view; file:// is refused by the browser tool). Claude Doc: https://claude.ai/artifact/5RYhvEN6CoiRnPAYDJWGGQ (launch countdown on top, whole register below).
- Countdown script: node scripts/build-countdown.mjs --write (whole register; lib and tests in scripts/build-countdown-lib.mjs, scripts/build-countdown.test.mjs, 4/4).
- A Vibe suggestion to put the countdown on the public coverage page waits in Needs attention (worktree agent-a794cd7f). Daniel decides it; do not touch that worktree.

DANIEL'S PREFERENCES THIS SESSION
- Short, plain answers and simple deliverables; he was frustrated by extra engineering around the countdown.

Pick the next closable row, and keep the H0 code/test -> H1 proof+tick -> H2 commit-pinned verifier shape.
