# X-Ray by Looplet: full chief handover for a new IDE, 2026-10-31 12:30 Brisbane

Written for: the incoming chief/operator who will run X-Ray from another IDE with several parallel chats and agents. Plain ASCII. Every path is absolute. Read sections 1 to 3 first (ten minutes), then run the first-hour checklist in section 12.

This file lives in two places (keep them identical):
- C:\repos\xray-coordination\HANDOVER-FULL-2026-10-31.md (the live coordination folder, NOT in git)
- C:\repos\xray-engine\HANDOVER-CHIEF-2026-10-31.md (in the repo, pushed to github; the repo also holds a text snapshot of the coordination folder in C:\repos\xray-engine\coordination-snapshot-2026-10-31\, see section 10)

## 1. State at handover

| Item | Value |
|---|---|
| Product | X-Ray by Looplet (owner Daniel Sivyer, danielsivyer9@gmail.com): source-linked drawing, takeoff, pricing, 3D review, electrical, imports |
| Main folder | C:\repos\xray-engine (branch codex/automatic-live-plan-trace-20261017 = the integration branch) |
| Integration tip | 2853862b4 (wave 40), pushed to remote `github` (https://github.com/affordablefencinggc/xray-by-looplet-claude-work.git, private) |
| Register | 375 rows in C:\repos\xray-engine\PROFESSIONAL-A-Z-CHECKLIST.md: 76 verified, 132 partial, 147 gap, 19 dependency-blocked, 1 failed. 208/375 state coverage, 20.3 percent complete |
| Launch scope (Daniel 2026-10-22) | residential, commercial, architecture, engineering, electrical = categories B C D E I P Q R T U X Z plus F S H N. 76 of 227 in scope are done |
| Rate | about 3 rows per day over the last 7 days (calendar time). Live clock: C:\repos\xray-engine\planning\whats-left.html |
| Proof currency | every ticked row is proven against current code: `node scripts/proof-expiry.mjs` 20/20 (pricing package) and `--register` 56/56. Keep it that way: a merge that expires a ticked row carries its re-run |
| Gates (all green at 2853862b4) | tsc 0; `node scripts/run-src-tests.mjs` 0 fail; `npm run build` 0; planning suites 34/34 |
| Disk | C: about 74 GB free of 1.9 TB (97 percent). It was 26 GB. Disk is the binding constraint on parallelism, see section 8 |
| Jev review | PENDING. Never claim approval. No production, native or hardware claim |

Merge history this stretch: wave 35 bc2477a36 (R-09), 36 65885b908 (C-10 blocks verified), 37 fc71102a1 (R-12 GLB federation), 38 229803f96 (C-11 parameters partial), screenshot rule 18f5ff8a3, 39 4b242434a (Codex A findings 15 to 17 fixed), 40 2853862b4 (D-12 undo-of-move boundary).

## 2. The structure: aggressive and reliable

The idea: many lanes edit in parallel, but only ONE writer touches shared files and only ONE merger touches the integration branch. Lanes never collide because they own disjoint files by board claim, and nothing is believed until a gate, a proof expiry check and (for new ticks) a chief re-run say so.

### Roles
| Role | Count | Does | Never does |
|---|---|---|---|
| Chief | 1 | merges deliveries at their delivered SHAs, runs gates, owns the register and shared files, re-pins expired rows, ticks rows, directs lanes, keeps the coordination files current | build features (except plan-to-3D topic 4 historically) |
| Build lane | up to 8 at once | one topic area each, own clone, own branch per piece, own port; red test first, fix, deliberate break, headless browser journey at both sizes, gates, expiry check, then DELIVERED report | edit shared files, merge, tick a row, claim approval |
| Reviewer (Codex A / codex-t2) | 1 | reads merged source, proof READMEs and register text, files numbered findings | build, run browsers |
| Independent QA (Codex C / chrome-qa) | 1 | checks the live app like a user, PASS / FAIL / DEFECT with captures | build, change anything |
| Subagents inside a chat | per chat | independent read-only checks and parallel proof runs (section 7) | edit files another subagent or chat claims |

### Invariants (the reliability)
1. Integration branch only moves by `git merge --ff-only` from the chief's scratch clone C:\repos\xray-engine-b0 after gates; then `git push github`. No lane pushes it.
2. Every lane merges the current integration tip into its branch before starting a new piece (merge, never rebase).
3. Claim files on the board before editing; collisions stop the lane and message the owner.
4. Shared files are chief-only: PROFESSIONAL-A-Z-CHECKLIST.md, public\industry-coverage\*, scripts\src-test-files.json, package.json, package-lock.json, CLAUDE.md, planning\professional-coverage\*.
5. A file a ticked register row lists expires that row. Prefer new modules, css and test suites. When a lane must touch such a file it re-runs the expired rows' harnesses UNCHANGED in the same branch and writes a pin line (section 3).
6. A row is ticked only by the chief, only after a chief re-run on the merged tree for new ticks.
7. Evidence is headless Chromium (Playwright) at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, a green run and an expected-red run, every capture opened and read before any claim. Synthetic fixtures only in public proof.
8. Stage explicit paths only. Never `git add -A`, `git add .`, reset --hard, clean, rebase, force-push, git worktree (hard-blocked by the hook). Every commit/push/merge command ends with `# checkpoint: <label>`.
9. Install nothing without Daniel's yes (npm ci in a clone needs it too).
10. Ask Daniel nothing mid-lane: write OWNER-QUESTION with the safe default applied and carry on.

### Lane map (current clones, ports, ownership)
Ports 8121 to 8139 are for lanes; 8140 is the chief's dev server for re-runs; 8135 is chrome-qa.

| Lane (chat name) | Clone | Topic and rows | Owns (by claim) | Status 2026-10-31 |
|---|---|---|---|---|
| chief (xray-engine-ad) | C:\repos\xray-engine-b0 (scratch merge clone); main folder C:\repos\xray-engine only for ff-merge and push | merge, gates, register, counts | register, coverage, manifest, CLAUDE.md, coordination folder | running |
| w-editor (xray-engine-41) | C:\repos\xray-engine-w-editor | drawing editor C and D rows, T-02/06/14/15, review findings | src\studio\architect\* (model.ts, ArchitectInspector.tsx, exchange.ts, dxfCurves.ts ...), editor harness | active: C-02 SPLINE import (feature/editor-c01-c02-followups); then D-12 features after I-08 merges |
| codex-1 | C:\repos\xray-engine-codex-1 | imports and exchange (I rows) | ArchitectSheets.tsx, issuedDrawingPdf.ts, importPreview.ts, bcf*, ifc.ts, landXml* | active (I-10 branch); 4 deliveries waiting, section 4 |
| codex-b | C:\repos\xray-engine-codex-b | electrical N-01 to N-14 | src\studio\industries\electrical\* | active (N-06); many proof-only deliveries waiting |
| codex-t2 (Codex A) | C:\repos\xray-engine-codex-t2 (about 860 old entries: do not clean) | independent review | review-2026-10-29\codex-t2.md | idle; owes review of waves 36 to 40 |
| chrome-qa (Codex C) | C:\repos\xray-engine-codex-chrome | independent browser checks | its audit reports | idle; has 5 checks queued (section 6) |
| w-services | C:\repos\xray-engine-w-services (clean at fc71102a1, branch feature/review3d-glb-real-file) | 3D review R-03, R-09, R-12 | new modules around the 3D viewers | NOT RUNNING (chat xray-engine-36 was killed 2026-10-31; nothing lost) |
| w-assistant | C:\repos\xray-engine-w-assistant | support report, redaction, X-10, Z-11 | assistant and redaction modules | not running |
| w-quality | C:\repos\xray-engine-w-quality | pricing E rows, quote PDF | src\studio\pricing\* (one branch at a time) | not running |
| w-lifecycle | C:\repos\xray-engine-w-lifecycle | Z-01, Q-11, Z-13, project lifecycle B and D | lifecycle and backup modules | not running |
| w-plan | C:\repos\xray-engine-w-plan | plan-trace and wall framing | plan-trace modules | not running |
| w-field | none now (reuse a clone) | construction F rows, 3D viewers | src\studio\industries\construction | not running |

Each lane's orders are in section 6 and in C:\repos\xray-coordination\handovers-2026-10-30\<lane>.md.

How to scale harder without losing reliability: run all 12 lanes only if disk allows (about 3 to 4 GB per clone with node_modules; at 74 GB keep at most 8 live clones and delete merged ones). Start lanes in this priority: chief, w-editor, codex-1, codex-b, w-quality, w-lifecycle, w-plan, w-assistant, then w-services/w-field. Reviewer and QA lanes run only after each pair of waves.

## 3. The chief loop (exact procedure)

Scratch clone: C:\repos\xray-engine-b0. Gates script template: C:\tmp\w40\gates.sh (copy and sed the folder). C:\tmp may not exist on a new machine: recreate from the template in section 3.5.

### 3.1 Merge a wave
1. `cd /c/repos/xray-engine-b0`; `git fetch /c/repos/<lane clone> <branch>`; note `git log --oneline -1 FETCH_HEAD`. NEVER fetch anything else before the merge (a second fetch overwrites FETCH_HEAD; this bit me once).
2. `git checkout -b merge/wave-<id> <integration tip>`; `git merge --no-ff FETCH_HEAD -m "Merge <lane> <piece> at the delivered branch tip # checkpoint: merge-<x>"`.
3. Register new suites: add their paths to the end of the array in C:\repos\xray-engine\scripts\src-test-files.json (`run-src-tests.mjs` refuses an incomplete manifest). Commit `test(manifest): ...`.
4. Gates in the background: tsc, `node scripts/run-src-tests.mjs`, `npm run build`, `node scripts/proof-expiry.mjs`, `node scripts/proof-expiry.mjs --register`; results in rc.txt and logs. Wait with a Monitor until rc.txt says done.
5. Expected result: every ticked row current, except rows the merge expired; each of those must have a lane re-proof (pin line in its README). Apply the pin lines to the register (section 3.3), re-run `--register`: must be N/N current.
6. Planning gate (expect 34 pass 0 fail): `node planning/professional-coverage/generate.mjs` first, then `node --test --test-reporter=tap planning/professional-coverage/assessment.test.mjs planning/professional-coverage/audit-crosswalk.test.mjs planning/professional-coverage/audit-reference-lock.test.mjs planning/professional-coverage/evidence-paths.test.mjs planning/industry-work/coordination.test.mjs`.
7. Commit register (R1) with explicit paths: PROFESSIONAL-A-Z-CHECKLIST.md, public\industry-coverage\catalogue.json, index.html, requirements.csv (+ audit-crosswalk.test.mjs and validation.json when a tick changes counts). Then `node scripts/build-countdown.mjs --write` and commit CLAUDE.md.
8. In C:\repos\xray-engine: `git fetch /c/repos/xray-engine-b0 merge/wave-<id>`, `git merge --ff-only FETCH_HEAD`, `git push github codex/automatic-live-plan-trace-20261017` (each command with `# checkpoint: wave<N>-...`).
9. Tell everyone: append to C:\repos\xray-coordination\codex-outbox.md a `MERGED-BY-CHIEF wave N -> integration <sha> (pushed): ...` line and `INFO all chats: merge <sha> before your next branch.`; edit line 5 of C:\repos\xray-coordination\FINISH-LINE.md; run `node progress-page.mjs` in C:\repos\xray-coordination; SendMessage the Claude lanes. Scripts for the stamped lines: `date '+%Y-%m-%d %H:%M'`.

### 3.2 Tick a new row (verified)
Edits in PROFESSIONAL-A-Z-CHECKLIST.md: the row (`- [ ]` to `- [x]`, State line, limits, "Code commit `sha`. Code: `files`. Proof: `path`"), the reconciliation line ("Current reconciliation, 2026-10-29:" counts and the wave sentence), the state table rows `| verified | N |` and the gap or partial row, and the "rows carry a verified state, and N rows are ticked" list. Then planning\professional-coverage\audit-crosswalk.test.mjs (verified.length, the ids list, the two `<strong>N</strong>` strings, validation.verifiedRequirements) and planning\professional-coverage\validation.json (`verifiedRequirements`). Template scripts: C:\tmp\w36.mjs (a tick), C:\tmp\w38.mjs (gap to partial), C:\tmp\w40.mjs (append an update). A new tick needs a chief re-run: copy the lane's harness unchanged into proof\growth\<date>-waveNN-reprove-<row>\, run it with TEMP and TMP inside the clone against the dev server on 8140, open captures, write a README, commit as H1 (example: C:\repos\xray-engine\proof\growth\2026-10-30-wave36-reprove-C-10\README.md).

### 3.3 Re-pin an expired row
The lane re-runs the row's harness unchanged and writes in its README a line `Pin: Code commit `<sha>`. Code: `<files>`. Re-proof: `<path>`.` The chief appends to that row: "Re-run <date> (<lane>, wave N, after <change> changed this row's files): harness copied unchanged, PASS at desktop 1280x800 and tablet 834x1112. <pin line>". `proof-expiry.mjs --register` judges from the last "Code commit" and the "Code:" list in the row text.

### 3.4 Traps that bit
- Backslashes vanish in sed replacements and `node -e` strings: use forward slashes in text, the Write tool or the Edit tool.
- Bash heredocs with apostrophes inside a single-quoted variable break: write the file with the Write tool.
- A second `git fetch` overwrites FETCH_HEAD.
- Never `Remove-Item` through PowerShell guard words like `rmdir /s`: use `Remove-Item -LiteralPath <p> -Recurse -Force`.
- A node_modules .node binding held open by a dev server blocks deleting a clone: find it with `Get-CimInstance Win32_Process` and stop only your own, identity-checked by creation time.
- `git log --branches --not --remotes` counts shared refs, so many worktrees show the same large "unpushed" number; compare with the integration branch instead.

### 3.5 Gates script template (C:\tmp\wNN\gates.sh)
```
cd /c/repos/xray-engine-b0
npx tsc --noEmit > /c/tmp/wNN/tsc.log 2>&1; echo "tsc $?" > /c/tmp/wNN/rc.txt
node scripts/run-src-tests.mjs > /c/tmp/wNN/src.log 2>&1; echo "src $?" >> /c/tmp/wNN/rc.txt
npm run build > /c/tmp/wNN/build.log 2>&1; echo "build $?" >> /c/tmp/wNN/rc.txt
node scripts/proof-expiry.mjs > /c/tmp/wNN/exp.log 2>&1
node scripts/proof-expiry.mjs --register > /c/tmp/wNN/expr.log 2>&1
echo done >> /c/tmp/wNN/rc.txt
```

## 4. Delivery queue (not merged yet), in the order I would take them

Verify each against integration first: `git merge-base --is-ancestor <sha> 2853862b4`. Source of truth: C:\repos\xray-coordination\codex-outbox.md (lines 186 to 232).

### Wave 41 (recommended next): codex-1 I-08 and I-14
- I-08 sheet exports, branch feature/exchange-i08-sheet-exports tip 316a9026ade9e7c6c556f02e1cb994d91848c231, code H0 464bf858e52fdfedf0e5186e21eed8576167050f. Proposed partial to VERIFIED. Touches ArchitectSheets.tsx and issuedDrawingPdf.ts: expires D-03 D-07 D-08 D-13 D-15; the delivery includes their re-proof packages (pin lines). Needs the chief re-run before ticking. Q-07 PASS (partial); Q-10 and D-12 incomplete checks documented.
- I-14 loss reports for DWG, IFC and PDF, branch feature/exchange-i14-issued-reports code 2ca7a7f1b453597380fcf238dbf86e4f252a7fce evidence b395dabc56b049e40a8170edbac5df868e6dd33f. Stays partial. Same D rows re-proofs.
- After wave 41 tell w-editor (message xray-engine-41) that ArchitectSheets.tsx is free for D-12 features.

### Wave 42: codex-1 I-04 and I-10
- I-04 BCF, branch feature/exchange-i04-bcf tip be996ecfe64b146cd6601c5c216926765a66966a, code 71508fdd1; partial. Adds a chooser-census change to src\studio\persistence\adversarialCancelFiles.test.ts: merge with care next to the glbFederation line.
- I-10 referenced files, branch feature/exchange-i10-referenced-files tip 8197eeb5608c, code b3e1c7cac1c3f3001a0ae408aba4905386712fe9; partial. Touches model.ts and ArchitectWorkspace.tsx: merge AFTER any w-editor model.ts delivery, and watch w-editor's C-02 branch (it claims exchange.ts, dxfCurves.ts).
- I-05 LandXML is BLOCKED: the runner needs src\studio\...\landXmlExchange.test.ts registered in scripts\src-test-files.json. Register that suite when its branch (feature/exchange-i05-landxml-codex1-1031, code commits c2a184cabb5df98f87c667a12531cc3cb5115a7c, 811c74cbf2...) is delivered, then tell codex-1.

### Wave 43: codex-b electrical (proof-only, partial stays partial)
Latest per row; check which are already ancestors of integration (N-07 was merged in wave 30):
- N-01 feature/electrical-n01-alias-model 4c670c4d80011b962323ec622ced871a76fc9b4a (historical wave-38 reproof; re-gate against current integration, it says so).
- N-05 feature/electrical-n05-lighting 5395b1c81 (evidence 2261dbb07; point-by-point cases) and the two earlier N-05 branches 26a75c88b (feature/electrical-n05-lighting-reproof) for reconciliation: keep one, record the others as superseded.
- N-06 feature/electrical-n06-current-reproof a6ea1a66ce811628aa145d5c2c0b2be9eaef19a6 (code pin c74e349fc798c04ad8b9be0b3e303b9dbaa3b04f).
- N-02 feature/electrical-n02-diversity-reproof 4590b6fd95162a5c1a698c1c3f54a6bc18344278; N-12 feature/electrical-n12-energy-reproof 3e35fd7c7; N-10 feature/electrical-n10-wave29-reproof 9cf61617a49f88188755f73d3b6dcd71edeba8a2; N-11 feature/electrical-n11-security-schedule afecf588fc5b4f2e48783b987cc20de0768177c2; N-07 feature/electrical-n07-panel-schedule-reproof 757e0b4c731c8019fe74b86635e05b31b90a1508 (check ancestry).
- Daniel has not yet answered whether to merge these; the offer is standing. They change no row state, so merging is low risk and keeps electrical proof current.

### Pending from w-editor (no delivery yet)
C-02 SPLINE import branch feature/editor-c01-c02-followups (will expire C-05 C-06 C-10 and re-run them). Then the optional C-01 marked-polyline export (my ruling: foreign and unmarked LWPOLYLINEs stay lines).

## 5. Rules decided by Daniel (do not relitigate)

C:\repos\xray-engine\CLAUDE.md (project rules, in git), C:\Users\danie\.claude\CLAUDE.md (his global rule: multi-view audit skill for any UI verification), and:
- 2026-10-22 launch scope (section 1).
- 2026-10-24 no worktrees at all, feature branches only, check the board, clones in sibling folders.
- 2026-10-26 ask before installing anything, npm ci in a clone included.
- 2026-10-28: free self-hosted sign-in (better-auth), no live search credential, no OCR install, re-pin ticked rows, a Jev receipt is not approval, doors not placed in unbroken walls, roof unchanged.
- 2026-10-29: metric AND imperial (metric default), S-02/S-03/S-13 to milestone 2, drop the grok extensions.js injection, stormwater m3/s, @pdf-lib/fontkit approved, keyboard point placement.
- 2026-10-30: housekeeping and old trees removed (section 9).
- 2026-10-31: screenshots rule (section 10). Chief calls pending Daniel: draft quote PDF prints the composed breakdown; held overlap items cannot be priced; walls stay at assumed height for tall roller doors; plain LWPOLYLINE stays lines.
- Memory notes for style: C:\Users\danie\.claude\projects\c--repos-xray-engine\memory\MEMORY.md (index) and the notes it lists (always round up, fewer layers and clear choices, headless browser only, etc.).

### Open OWNER-QUESTIONS (safe default applied in each)
1. Merge Codex B's electrical branches as a wave? (default: wait for his yes; offered)
2. Wave 41 (I-08, I-14) go-ahead? (default: wait)
3. Can R-09 (design measure) be ticked? Default: stays partial.
4. Is the bundled Ruffles plan (public\models\ruffles) acceptable as a sample in proof captures? It shows a real lot address and names. Default: not used.
5. Where does a support report go and do tickets stay device-only? Default: device-only, nothing sent.
6. The 8 undecided public\ items and where public\eng.traineddata came from (w-lifecycle to answer).
7. The encyclopedia PDF C:\Users\danie\Documents\encylopedia.pdf (42 pages, no text layer): needs his yes to install poppler or a pasted text copy (Google Doc id 1nejQq0fDvhrCpEj9sMNb_mSwb-WDSKPHVx5l45Pbehg). It would feed F, S, H engine rows.
8. Housekeeping leftovers (section 9).

## 6. Orders per lane (copy the detail from the handover files)

Per-lane files, all in C:\repos\xray-coordination\handovers-2026-10-30\: COMMON.md (shared rules), w-editor.md, codex-1.md, codex-b.md, codex-t2.md, chrome-qa.md, claude-workers.md (w-services, w-assistant, w-quality, w-lifecycle, w-plan, w-field). Older per-chat briefs: C:\repos\xray-coordination\CODEX-1.md, CODEX-A.md, CODEX-B.md, CODEX-C.md, agent-brief-common.md (full rulebook, also read by Claude workers).

| Lane | Next orders, in order |
|---|---|
| w-editor | C-02 SPLINE import then C-01 marked polylines; D-12 features (click-to-reference, Section target, default viewports) after I-08 merges; then remaining C rows. Never T-02/06/14/15 changes unless owned (it owns them) |
| codex-1 | I-10 delivered; I-05 after manifest registration; finding 18 (import preview omits curves; importPreview.ts); geoJsonExchange.ts used-id list lacks target.polylines/splines and the panel must say they are not exported; fix SHA-256 typo in the T-07 README; I-02 I-06 I-12 parked |
| codex-b | continue N rows by biggest named boundary with no new dependency; explain the Read-Only Mode in the embedded MVA phone and tablet frames; no sign-off claims |
| codex-t2 | review waves 36 to 40: C-10 blocks (wave 36), R-12 GLB (37), C-11 parameters (38), findings 15 to 17 fixes (39), D-12 undo-of-move (40); confirm fixes for findings 15 to 17 are real; open findings from the bc2477a3 review (U-14 short-string redaction, R-12 Float32 federation precision, R-09 displayed accuracy, stale U-14 banner note) and finding 18 stay open until fixed; append CHECKED lines |
| chrome-qa | on current integration: R-09 design measure (2.700 m edge, 11.039 m diagonal, Escape, Explode refusal); R-12 backup round trip; D-12 keyboard callouts and C-12 headings; the 230.79 m2 Revision Delta question on the 9x6 m demo (net design area equals order area; report numbers, change nothing); the Amount column breaking figures in "Review quote for issue" |
| w-services | R-09 scale check (independent reading of a known plan dimension), then R-03, then findings on R-12 Float32 precision |
| w-assistant | X-10; Z-11 and Z-08 remaining; hand the PriceBookPanel error wording to w-quality (that file expires 14 rows: one branch only) |
| w-quality | E-08; the Amount column fix in PriceBookPanel.tsx bundled with every other change to that file in ONE branch; remaining E rows |
| w-lifecycle | Z-01, Q-11 (reproduced build, no native claim), Z-13 re-run, saveStateOf label; answer eng.traineddata question; B and D lifecycle gap rows in dependency order |
| w-plan | real-plan regression check (Daniel's Wardoo PDF, local only, never committed) then the F or T framing row with the biggest boundary |
| w-field | construction F rows (13 of 14 left): F-01 offline packages and F-03 submittals first; coordinate SourceBuildingViewer.tsx with w-services |

Known blockers (not lane work): B-05 offline restart (no service worker), U-03 multi-monitor and tablet, B-11 forced mid-write termination, B-09/B-12/B-13 clean machine, Q-11 reproduced build, Q-13 installed-app verification (failed), 19 dependency-blocked rows awaiting an account service decision.

13 whole categories (G, H, J, K, L, M, N, O, S, W, Y, SO, PH) need engineering engines that do not exist yet; the encyclopedia would feed some of these.

## 7. Parallel agents inside a chat (safe pattern)

- Subagents are good for: read-only audits, independent re-reads of a proof README against captures, running the same harness at desktop and tablet simultaneously (distinct ports and TEMP folders), checking one row each for expiry. Brief them with the files and what is ruled out; they see only the prompt.
- Never let two agents edit the same file or the same clone concurrently. One editor per clone. Never spawn agents with worktree isolation (blocked).
- A lane's "break it on purpose" red run mutates source temporarily: only that lane's chat may do it, and nothing else may read that clone meanwhile. The 2026-10-30 incident (a second chat edited glbFederation.ts during another chat's red run) is why: see `feedback-check-live-owner-before-touching-clone.md` in the memory folder. Before touching any clone, check ListAgents/board for a live owner.
- Workflows (the Workflow tool) are only allowed when Daniel asks in his words.

## 8. Throttles

- Disk: no new clones without the chief; TEMP and TMP inside your own clone (node_modules\.cache\w-tmp); delete headless profiles after every run; never copy capture folders; after merge, delete merged local branches. Measure with `df -h /c` and PowerShell `(Get-PSDrive C).Free`.
- Ports: lanes 8121 to 8139, chief 8140. A dev server must be stopped (identity-checked by creation time) before a clone is removed. Known stale: pid 31808, port 8081, from C:\repos\xray-engine-fc, started 24 Oct 2026, not mine.
- Browser: headless only (visible browsers confined Daniel's cursor).
- Background loops running in the chief session: `node status-page.mjs --loop` and `node progress-page.mjs --loop` in C:\repos\xray-coordination (outputs status.html every minute, progress.html). Restart them in the new IDE if wanted; do not run two copies.

## 9. Housekeeping state (Daniel: "remove old trees")

Done 2026-10-31: 774 temp scratch folders (57.1 GB) via C:\repos\xray-coordination\cleanup-temp.ps1; C:\repos\_retired-clones-2026-10-29 (6 clones; the one unmerged w-ux commit saved as local branch wip/ux-unfinished-rows in C:\repos\xray-engine, NOT pushed); C:\repos\xray-engine-ad. No git worktrees exist in C:\repos\xray-engine.

Left, needs Daniel's decision or a stopped process:
- C:\repos\xray-engine-fc: clean and fully merged but a vite dev server (pid 31808) holds a file open; stop it (identity check) then delete. Frees 3 to 4 GB.
- C:\repos\xray-engine-codex-t2 (11.4 GB, about 860 uncommitted entries, 2 stashes): Codex A's clone; ask before touching.
- C:\repos\xray-engine-codex-b-* extra folders, xray-engine-n11-reproof-retries, xray-engine-proof-archive-20261019 and -20261020: old Codex scratch; audit then delete the clean ones.
- About 200 other-project folders in C:\repos (Looplet, Loopletaccounting-*, wt-*, v11*-scratch, shed-*, riley-*, _backup-*): audit in C:\tmp\audit-repos.json (rebuild with C:\tmp\audit-repos.mjs). Only 2 are safe by evidence: C:\repos\pp-pr69-wintest and C:\repos\riley-prompt-release-fix-20261003. 158 are not git repos (cannot be verified), the rest have uncommitted or unpushed work. Do not delete without Daniel.

## 10. Where everything is (document index)

### In the repo C:\repos\xray-engine (git, github)
- CLAUDE.md (read first every session: countdown, launch scope, order of work, per-row shape, standing rules, working rules for chats)
- PROFESSIONAL-A-Z-CHECKLIST.md (the 375-row register, chief-only) and PROFESSIONAL-A-Z-CHECKLIST related: planning\professional-coverage\generate.mjs, validation.json, audit-crosswalk.test.mjs, assessment.test.mjs, evidence-paths.test.mjs, audit-reference-lock.test.mjs; public\industry-coverage\catalogue.json, index.html, requirements.csv
- NEXT-CHAT-HANDOVER.md (gates, standing rules, blockers; older blocks are stale, read the 2026-10-27 block and the standing rules), AZ-WAVE3-LEDGER.md, AZ-CLOSEOUT-LEDGER.md, AGENTS.md, AGENTS.project.md, AGENTS.override.md
- codex-work\README.md, WORK-MAP.md, NEXT-LOT.md, TOPIC-1-drawing-and-takeoff-editing.md, TOPIC-2-electrical.md, TOPIC-3-3d-review.md, TOPIC-4-plan-to-3d.md, deliveries\
- planning\whats-left.html (live clock), planning\progress.html, planning\WHERE-TO-SEE-IT.md, planning\industry-work\, planning\handovers\
- scripts\coord\board.mjs (board: status, check, claim, release), scripts\guardrails\hook.mjs (hard rules), scripts\proof-expiry.mjs (--register), scripts\build-countdown.mjs (--write), scripts\run-src-tests.mjs, scripts\src-test-files.json (manifest, chief-only)
- proof\growth\ (all evidence; each package has README.md; examples: proof\growth\2026-10-30-wave36-reprove-C-10\README.md, proof\growth\2026-10-30-c11-parameters\README.md, proof\growth\2026-10-30-review-findings-15-17\README.md, proof\growth\2026-10-31-d12-remaining\README.md)
- .agents\skills\ledger\SKILL.md, .agents\skills\xray-engine\SKILL.md, .agents\skills\fast-cdp-testing\SKILL.md

### Outside git: coordination folder C:\repos\xray-coordination (snapshot copy in the repo)
- FINISH-LINE.md (line 5 = current integration; the team table), FINISH-LINE-v4..v6 (history)
- codex-outbox.md (DELIVERED, CHECKED, BLOCKED, MERGED-BY-CHIEF lines), codex-inbox.md (chief orders to Codex)
- board.json (live claims; board.json.28352.tmp is a stray)
- agent-brief-common.md (full rulebook for lanes), CODEX-1.md, CODEX-A.md, CODEX-B.md, CODEX-C.md, chrome-findings.md
- handovers-2026-10-30\ (COMMON.md, w-editor.md, codex-1.md, codex-b.md, codex-t2.md, chrome-qa.md, claude-workers.md) and older handover-chief-2026-10-27.md, handover-48.md, handover-89.md, handover-89-scripts\
- status.html and status-page.mjs (team page every minute), progress.html and progress-page.mjs (progress and photo timeline), w-editor-status.html, status-page.log, progress-page.log
- review-2026-10-28\, review-2026-10-29\ (Codex A reports; codex-t2.md holds numbered findings), chrome-qa-review-20261028\, chrome-qa-review-20261029\, jev-reviews\
- cleanup-temp.ps1 (dry run by default; -Delete), shot-filer.mjs (screenshot library, section 11)

### Screenshots library (Daniel's rule 2026-10-31)
C:\Users\danie\Pictures\xray\xray, organised as <category letter>\<row>\<date>\<label>-<desktop|tablet>-<red|green>-<name>.png. File with `node C:\repos\xray-coordination\shot-filer.mjs <folder-or-image> --row C-11 --label <name> [--apply]` (previews without --apply; skips any file whose SHA-256 is already in the library; index in .hash-index.json). Existing loose files in the folder stay where they are. "That running document" (Daniel's phrase) was taken to be the register; the rule is written in CLAUDE.md, the register header, agent-brief-common.md and handovers-2026-10-30\COMMON.md. If he meant the progress page photo timeline, point it at this folder (open).

### Memory (the previous chief's notes)
C:\Users\danie\.claude\projects\c--repos-xray-engine\memory\MEMORY.md plus each note it lists. Most useful: feedback-no-worktrees-feature-branches.md, feedback-ask-before-installing.md, feedback-headless-browser-only.md, feedback-avoid-expiring-rows.md, feedback-regex-backslashes-in-generated-edits.md, feedback-check-live-owner-before-touching-clone.md, feedback-screenshots-library.md, reference-reproving-expired-rows.md, reference-architect-row-reprove-recipe.md, reference-editor-journey-harness.md, reference-dev-server-start-stop.md, reference-real-plan-regression-check.md, project-owner-decisions-2026-10-28.md, project-owner-decisions-2026-10-29.md, project-team-chief-codex.md. A text snapshot is in C:\repos\xray-engine\coordination-snapshot-2026-10-31\memory\.

### Scratch (may be gone on a new machine)
C:\tmp\w36.mjs, w37.mjs, w38.mjs, w39.mjs, w40.mjs (register edit scripts, templates for ticks and updates), C:\tmp\w36\ to w40\ (gates logs), C:\tmp\audit-repos.mjs and audit-repos.json. Copies of the register scripts are in the snapshot folder.

## 11. Evidence standards (what "done" means)

Row verified means: code diff plus executed proof: a red test written first on the old code, the fix, deliberate breaks of the fix all caught, a browser journey (real pointer and keyboard events, headless) green at desktop 1280x800 and tablet 834x1112 plus an expected-red run, every capture opened and described, gates green, expiry check green, a README with limits and a pin line, then the chief's own re-run on the merged tree and a tick. Partial means real implementation with executed proof and a named remaining boundary. Never claim Jev approval, production, native or hardware behaviour.

## 12. First-hour checklist for the new operator

1. Read C:\repos\xray-engine\CLAUDE.md, then this file, then C:\repos\xray-coordination\FINISH-LINE.md and the last 30 lines of C:\repos\xray-coordination\codex-outbox.md.
2. `cd C:\repos\xray-engine` then `git fetch github` and confirm `git rev-parse HEAD` equals 2853862b4 or later; `node scripts/coord/board.mjs status`.
3. Check disk (`df -h /c`). If under 30 GB free stop starting lanes and fix that first (section 9).
4. Confirm C:\repos\xray-engine-b0 exists and is clean; if not make it with `git clone C:\repos\xray-engine C:\repos\xray-engine-b0` (ask Daniel: it is a new folder) and `npm ci` (ask).
5. Start the chief loop at section 4 wave 41 once Daniel says yes. Meanwhile start the lanes below.
6. Start order for lanes (paste one line per new chat; each reads the rulebook first):

   `You are <lane>. Read C:\repos\xray-coordination\agent-brief-common.md, then C:\repos\xray-coordination\handovers-2026-10-30\COMMON.md, then C:\repos\xray-coordination\handovers-2026-10-30\<file>.md (and, for Codex lanes, C:\repos\xray-coordination\CODEX-<X>.md). Merge integration into your branch first. Your clone is <clone>. Report to the chief.`

   Lane files: w-editor.md (also read its UPDATE sections), codex-1.md, codex-b.md, codex-t2.md, chrome-qa.md, and the matching section of claude-workers.md for w-services, w-assistant, w-quality, w-lifecycle, w-plan, w-field. Update the "Status" column and the paste target in FINISH-LINE.md as lanes start.
7. Every lane reports: Claude lanes by SendMessage to the chief's session name; Codex lanes by DELIVERED/CHECKED/BLOCKED lines in codex-outbox.md. The new chief should publish its own session name in FINISH-LINE.md line 3 so lanes know whom to message (the previous chief was xray-engine-ad; its session may be gone).
8. Re-run every 10 minutes while lanes work: `node scripts/coord/board.mjs status`, read the outbox tail, `git log --oneline -3`, `df -h /c`. Nudge idle lanes by message or by a new paste.

## 13. What the previous chief owed when it stopped

- Wave 41 and later merges (section 4), the three open owner answers, the encyclopedia PDF, and the other-project folder cleanup.
- w-services (R-09 scale check) was killed mid-start; restart it with the claude-workers.md section.
- The chief's own two background loops (status page, progress page) die with its session.
- Untracked in the main folder: proof\growth\2026-10-28-chrome-audit-R-07-R-08-current-integration\ (chrome-qa's, not mine; chrome-qa must commit or remove it).

## Addendum 2026-10-31 13:30 (chief): what changed after this handover was written

- Integration is now 47dfb130d (waves 41 C-02 spline import, 42 C-01 polyline mark, 44 D-12 default viewports, 45 D-12 section target; C-13 register text reconciled with the plot-style packages). 56/56 ticked rows current.
- Wave 43 (codex-1 I-08, I-14, I-04) is merged but HELD, NOT pushed: branch merge/wave-1031f tip c5367ea5d in C:/repos/xray-engine-b0. It expires 13 ticked rows (C-03 C-04 C-05 C-06 C-09 C-14 T-07 T-12 and D-03 D-07 D-08 D-13 D-15) and codex-1's re-proofs were each run on a branch that lacked the others. The chief ordered codex-1 (C:/repos/xray-coordination/codex-inbox.md, ORDER line of 2026-10-31 13:42) to run one combined re-proof pass on that exact tip on a branch feature/exchange-wave43-reprove. When it delivers: fetch it into b0, merge it into merge/wave-1031f, resolve the manifest conflict (integration registered sheetSectionTarget.test.ts at the end of scripts/src-test-files.json, wave 43 registers bcfExchange.test.ts and issuedConversionReport.test.ts there; keep all), pin each row from the new READMEs (Pin line = merged tip sha), run gates, push.
- I-10 (codex-1, 8197eeb56) conflicts with I-08 and I-14 in ArchitectSheets.tsx (imports and the PDF export body). Codex-1 resolves it after the re-proofs.
- Codex B pushed two more branches into the shared repo (its paste of 2026-10-31 12:50): feature/electrical-n01-alias-model at 4c670c4d8 (16 commits not in integration; proof only) and feature/review-measure-finish at 0f5b23055 (11 older commits: R-09 scale-gated 3D distance measure, R-04 model visibility state, R-03 saved model section clipping, R-10 project-local threaded model issues). The R commits are OLD (pre-wave 13); R-09 and R-10 were since done differently (w-services wave 35 and wave 13a), so do not merge blindly. Hand them to w-services (R lane) to compare: R-03 and R-04 may be real unmerged work worth rebasing by merge onto the current viewers.
- w-editor (xray-engine-41) now: C-08 copy to another level (feature/editor-next-rows, zero expiry), then C-12 placed text and leaders as (a) entity plus typed placement, (b) DXF/PDF, (c) click tool after ArchitectWorkspace.tsx is free. D-12 (3) click-to-reference waits for wave 43 to land.
- Housekeeping: xray-engine-fc, _retired-clones-2026-10-29, xray-engine-ad removed; C: swings 35 to 90 GB because the Windows pagefile is 171 GB (C:/pagefile.sys) and hiberfil.sys is 55 GB (Daniel can run powercfg /h off in an admin terminal). Codex B clones xray-engine-codex-b-n13 and xray-engine-codex-b-electrical still hold uncommitted proof that exists in no commit: keep until codex-b commits it.
- Screenshots go to C:/Users/danie/Pictures/xray/xray via C:/repos/xray-coordination/shot-filer.mjs (rule of 2026-10-31).

---
## ADDENDUM 2026-11-04 (chief xray-engine-ad): waves 46 to 56, and how the team works now

State: integration 0454f5cbb (pushed to github). 81 of 375 verified (it was 77 on 31 Oct). Waves 52 to 56 merged: I-05 LandXML (gap to partial), C-12 (b) issued notes and (c) note click tool, the combined electrical branches of codex-b (wave 54; n05-lighting-reference deliberately NOT merged, see the outbox INFO of 2026-11-04 05:20), E-08 ticked (pricing package), F-05 F-03 J-09 ticked (proof workers), B-11 updated (stays partial). The plan and the ranked list of what is left: ROAD-TO-375-2026-11-04.md (same folder). No Codex is running; codex-m (CODEX-MASSIVE-PROMPT-2026-11-01.md) was never started.

How work runs now (it moved the count from 77 to 81 in one session):
1. Read-only ranking agents classified every partial row (proof-only / small-build / owner-decision / ...). About 20 rows are proof-only.
2. Proof workers (Agent tool, general-purpose) each take ONE proof-only row in an idle lane clone (C:/repos/xray-engine-w-services port 8121, -w-quality 8122, -w-lifecycle 8123, -w-plan 8124, -codex-1 8125, -w-assistant 8126) following PROOF-WORKER-BRIEF.md: a new proof folder only, green and expected-red at 1280x800 and 834x1112, README with a Pin line, commit on feature/proof-<row>-1104, no push. They never edit the register.
3. The chief fetches the branch into C:/repos/xray-engine-b0 (merge/wave-<date><letter> from the integration tip), opens a capture or two per row, registers new suites, runs gates (C:/tmp/w56/gates.sh pattern: tsc, run-src-tests, build, proof-expiry and --register), applies a register script (C:/tmp/w62.mjs pattern: tick text with a Pin line that LISTS the code files, counts in the reconciliation line, state table, ticked-ids sentence, audit-crosswalk.test.mjs ids and counts, validation.json), generate.mjs, planning suites 34/34, countdown, fast-forward the main folder, push.
4. Pricing-package rows (E rows, X-07 etc., rows.mjs) tick through refresh-proof and pin-verify: NOTE refresh-proof keeps only the LAST row per shared package, so pass the row whose harness you want last (e.g. --rows E-09,E-08), and use --skip-gates for a second pass on the same commit. Pin-verify takes two passes (first 15/17, commit the steps files, then 17/17).
5. A tick needs the WHOLE acceptance sentence. B-11 stays partial because native and mixed-version drills are named as not run.

Gotchas met this session: a combined merge needs ONE re-run of the architect rows on the merged tree (C-05 C-06 C-10 were proved on two different trees; fixed with a chief re-run on 0fc9451f6); copy the reader script (tests/*.py) into the package before running a harness that spawns it; `proof-expiry --register` reports a row that names a commit but lists no files as no-deps (a tick must list its code files in a Pin line); the ticked-ids sentence in the register ends with 'and `Z-13`' so a regex run misses it.

Idle or finishing: w-editor is xray-engine-dd (it was xray-engine-f2 / 41): C-12 (c) delivered; ordered to do D-12 end-to-end and C-08 (both proof-only) before C-11, C-07, C-13. Owner questions still open: ROAD-TO-375 section 4.
