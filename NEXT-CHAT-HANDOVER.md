# X-Ray by Looplet - A-Z verification handover

```
cd C:\repos\xray-engine
```

Continue the X-Ray by Looplet A-Z verification on C:\repos\xray-engine.

REPO STATE
- Branch: codex/automatic-live-plan-trace-20261017
- HEAD: the tip of this branch. The state below was measured at f0d9a534 "chore(ledger): commit the register and master-plan working state"; this handover file and the tool-scratch ignore commit sit on top of it, so the branch tip is a few commits ahead of that hash.
- Pushed and in sync with github/affordablefencinggc/xray-by-looplet-claude-work.git (fast-forward, no force). Remote tip == local HEAD.
- Working tree clean: 0 modified, 0 staged, 0 untracked. git fsck clean, .git 889 MB, 0 loose objects.
- Dev preview: http://127.0.0.1:8080/ (npm run dev; restart it if it is not responding).

TOOLING (Vibe) - READ BEFORE LAUNCHING A SESSION HERE
- vibe is installed: C:\Users\danie\.local\share\vibe\versions\2.8.3\vibe.exe with the shim C:\Users\danie\.local\bin\vibe.cmd, and .local\bin is on the user PATH. "vibe --version" reports v2.8.3.
- ALWAYS start it from a terminal already in the repo: cd C:\repos\xray-engine then vibe. A session launched by double-clicking the exe (or from a shortcut or an IDE task) inherits C:\Windows\System32 as its working directory, and Vibe then takes that as its project root: every write outside it is refused and its own .vibe state dir hits EPERM. The symptom is a session that cannot write to the repo at all. Vibe's run\budget\<pid>.json records the root, so check it if a session looks stuck.
- Vibe rewrites the project .gitignore on every launch (it replaces the .vibe rule with its own block and appends .claude/). This repo tracks 13 files under .claude/, so run "git restore -- .gitignore" after a Vibe launch to drop that edit. The committed block is .vibe/, .codex/ and .superpowers/; .claude/ stays tracked on purpose.
- A Vibe session in this repo creates .vibe/ in the working tree (gitignored) and builds a ~475 MB index cache at .vibe/atlas/graph.json on first launch (also gitignored, but it is 475 MB of disk).

REGISTER STATE
- 18 verified / 90 partial / 18 checked of 375 rows; 108/375 state coverage; app completion 18/375 = 4.8%.
- Verified rows: B-01, B-04, B-07, B-10, C-03, C-09, C-14, D-02, D-09, E-03, Q-01, Q-03, Q-14, T-01, T-09, T-10, T-13, X-02.
- Files: PROFESSIONAL-A-Z-CHECKLIST.md, planning/professional-coverage/validation.json (verifiedRequirements 18), planning/professional-coverage/audit-crosswalk.test.mjs (expects 18 checked rows), public/industry-coverage/* (regenerated).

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
- B-05 offline restart: no service worker or offline app shell; page.reload with the browser offline fails with net::ERR_INTERNET_DISCONNECTED.
- U-03: multi-monitor, hidden-grid and tablet gaps remain.
- B-11 needs a real forced mid-write termination; B-09/B-12/B-13 need per-module records or a clean machine; Q-11 needs a build reproduced from its recorded hashes; C-04, C-11, C-12 and the other gap rows need features, not proof.

NEXT ROW: D-14 "Bookmarks and saved views" (checklist line 756, currently not-assessed)
- Acceptance line: "Personal navigation restores the correct page and viewport." D-14 is one of the 13 document-register rows that were reset to not-assessed on 2026-10-19 because their current row-specific rationale had to be revalidated, so it needs a fresh assessment, not a promotion of old evidence.
- The feature already exists: src/studio/SourceSheetBookmarks.tsx, src/studio/sheetBookmarks.ts, and the bookmark and remove-bookmark actions in src/studio/sheetLifecycle.ts. The lifecycle is bound to the source revision: the storage key carries the job, document, sha256, importedAt and page count, parseSheetLifecycle refuses a lifecycle from another source revision, and it refuses duplicate saved-view identities.
- The gap in the existing tests (src/studio/sheetBookmarks.test.ts and src/studio/sheetLifecycle.test.ts): they cover a single save and restore plus persistence. Nothing covers restoring views on two different pages after a reload and a reorder, nor the refusal of a view from a different source revision, nor the refusal of tampered or duplicated saved views.
- Planned shape, in the same H0 -> H1 -> H2 order as the rows above:
  1. H0: add src/studio/sheetBookmarkNavigation.test.ts covering that gap and register it in scripts/src-test-files.json. Test-only commit.
  2. H1: browser harness under proof/growth/2026-10-21-d14-saved-views/ using a generated synthetic 3-page PDF; run it at desktop 1280x800 and tablet 834x1112 with real pointer events: save a named view, switch page, open the view, resize, reload, remove. Then steps/D-14.md, tick the row, validation.json and the crosswalk test to 19, regenerate the report, and commit the proof.
  3. H2: verify.mjs and verification.log pinning the test commit and the proof commit, plus the record addendum, then push.
- State movements when D-14 lands: verified 18 -> 19, not-assessed 13 -> 12, checked 18 -> 19, and partial stays 90 (the row is currently not-assessed, not partial). The state coverage therefore rises 108 -> 109 / 375, and app completion becomes 19/375 = 5.1%.
- Nothing on D-14 has been written yet: no test, no harness, no tick, no commit. The register still reads 18 verified.

FALLBACK
- A hash-verified copy of the 3205 files that were untracked before the backup commits sits outside the repo at C:\Users\danie\AppData\Local\Temp\opencode\xray-untracked-backup-2026-10-21T12-45-47 (3206 files, 105.9 MB, backup-manifest.json with per-file sha256).

Pick the next closable row, and keep the H0 code/test -> H1 proof+tick -> H2 commit-pinned verifier shape.
