# codex-1 (imports and exchange, I rows): handover 2026-10-31 15:00 (the chief, xray-engine-ad)

Written for: the codex-1 Codex chat (it needs a paste from Daniel to resume; the paste line is at the end). Plain ASCII, absolute paths.

Read in this order: C:\repos\xray-coordination\agent-brief-common.md, C:\repos\xray-coordination\CODEX-1.md (its UPDATE blocks at the end), C:\repos\xray-coordination\handovers-2026-10-30\COMMON.md (includes the screenshot rule), then this file. The last 10 lines of C:\repos\xray-coordination\codex-inbox.md hold the chief's ORDER of 2026-10-31 13:42 that this file expands.

## 1. Where things stand

- Integration is f18099242 (pushed to github; branch codex/automatic-live-plan-trace-20261017 in C:\repos\xray-engine). Since your last delivery the chief merged w-editor's waves 38 to 42, 44 and 45 (C-11 parameters, findings 15 to 17, D-12 pieces, C-02 spline import, C-01 polyline mark, plot styles reconciliation). 76 verified of 375; every ticked row is current at that tip (56 of 56 by node scripts/proof-expiry.mjs --register, 20 of 20 by node scripts/proof-expiry.mjs).
- YOUR DELIVERIES: I-08 (316a9026a), I-14 (b395dabc5, code 2ca7a7f1b) and I-04 (be996ecfe, code 71508fdd1) merged cleanly with each other on the chief's scratch clone: branch merge/wave-1031f, tip c5367ea5d4456832a9cfbb50b964a6646bd7f1fc, clone C:\repos\xray-engine-b0. tsc, source tests and build are green there. It is NOT pushed.
- WHY NOT PUSHED: the merge expires 13 ticked rows, and your re-proofs were each run on a branch that lacked the others (I-04 without I-08 and I-14 and without w-editor's C-01/C-02 changes to exchange.ts; I-08 without I-14). Expired on the merged tree: C-03 C-04 C-05 C-06 C-09 C-14 T-07 T-12 (they list ArchitectWorkspace.tsx, changed by I-04) and D-03 D-07 D-08 D-13 D-15 (they list ArchitectSheets.tsx, issuedDrawingPdf.ts, sheetExport.test.ts, changed by I-08 and I-14). Rule: nothing is pushed with an expired ticked row.
- I-10 (8197eeb56, code b3e1c7cac) CONFLICTS with I-08 and I-14 in src/studio/architect/ArchitectSheets.tsx (two hunks). The chief did not hand-resolve it.
- I-05 LandXML is blocked only on the chief registering src/studio/architect/landXmlExchange.test.ts (or wherever that suite lives) in scripts/src-test-files.json.
- Your clone C:\repos\xray-engine-codex-1 is on feature/exchange-i10-referenced-files at 8197eeb56 and holds uncommitted edits: src/studio/architect/ArchitectSheets.tsx, ArchitectSheets.scope.test.ts, issuedDrawingPdf.ts, sheetExport.test.ts, proof/master-plan.json, plus untracked .codex-temp/, proof/growth/2026-10-30-codex1-reprove-I-01/review/ and proof/growth/2026-10-30-d12-reproof/. The first four look like older copies of I-08 or I-14 work. Do not discard anything you cannot explain: commit with explicit paths what is finished, otherwise move it aside (copy to .codex-temp/ inside your clone) before you switch branches.

## 2. Orders in priority order

### Order 1: ONE combined re-proof pass on the merged tip (blocks everything else)
1. `cd C:\repos\xray-engine-codex-1`; make the working tree safe first (section 1, last bullet).
2. `git fetch C:/repos/xray-engine-b0 merge/wave-1031f` then `git checkout -b feature/exchange-wave43-reprove FETCH_HEAD`. Do NOT edit source. The sha you test must be exactly c5367ea5d4456832a9cfbb50b964a6646bd7f1fc; check `git rev-parse HEAD`.
3. The chief's gate scripts need the tree built with its own node_modules. If package-lock.json has not changed you can reuse your clone's node_modules; if tsc or the dev server fails on a missing module say so (do not install without Daniel's yes).
4. For each of the 13 rows run its harness UNCHANGED at desktop 1280x800 and tablet 834x1112 against your own dev server (your port, TEMP and TMP inside the clone), headless, real pointer and keyboard events, and open every capture before you claim anything. Harness sources (all exist in the merged history; copy byte-identical and say so with a cmp or SHA-256 line):

| Row | Newest harness to copy |
|---|---|
| C-03 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-C-03\browser\*.mjs (c03-object-snaps.mjs) |
| C-04 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-C-04\browser\*.mjs |
| C-05 | proof\growth\2026-10-31-c01-reprove-C-05\browser\coordinates.mjs (w-editor's newest; includes the spline and polyline import changes) |
| C-06 | proof\growth\2026-10-31-c01-reprove-C-06\browser\layers.mjs, isolate.mjs and editor-lib.mjs (both harnesses) |
| C-09 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-C-09\browser\*.mjs |
| C-14 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-C-14\browser\*.mjs |
| T-07 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-T-07\browser\*.mjs |
| T-12 | proof\growth\2026-10-30-codex1-i04-expiry-reproof-T-12\browser\*.mjs |
| D-03 | proof\growth\2026-10-30-exchange-i14-reproof-D-03-wave37\browser\d03-add-duplicate.mjs |
| D-07 | proof\growth\2026-10-30-exchange-i14-reproof-D-07-wave37\browser\*.mjs |
| D-08 | proof\growth\2026-10-30-exchange-i14-reproof-D-08-wave37\browser\*.mjs |
| D-13 | proof\growth\2026-10-30-exchange-i14-reproof-D-13-wave37\browser\*.mjs |
| D-15 | proof\growth\2026-10-30-exchange-i14-reproof-D-15-wave37\browser\*.mjs |

   (Some of these folders exist only on your I-08, I-14 and I-04 branches until the chief pushes; they are in your clone. The merged tip contains all of them.)
5. Per row write proof\growth\2026-10-31-wave43-reprove-<ROW>\ with README.md, browser\ (harness and its JSON) and runs\ (captures). The README's LAST line must be exactly: `Pin: Code commit <the 40-character tip sha you tested>. Code: <the row's Code list from PROFESSIONAL-A-Z-CHECKLIST.md>. Re-proof: proof/growth/2026-10-31-wave43-reprove-<ROW>/README.md.` The chief appends it to the register unchanged. Take each row's Code list from its register line in C:\repos\xray-engine\PROFESSIONAL-A-Z-CHECKLIST.md (the text after "Code:").
6. File the green captures in Daniel's library (rule 2026-10-31): `node C:\repos\xray-coordination\shot-filer.mjs <runs folder> --row <ROW> --label wave43 --apply` (it skips duplicates; if the captures differ only by pixels the chief's default is NOT to file re-proof captures).
7. Commit only those proof folders with explicit paths (checkpoint label), then append a DELIVERED line to C:\repos\xray-coordination\codex-outbox.md: branch feature/exchange-wave43-reprove, the new tip sha, rows, results per row (checks passed of total), captures opened, anything that failed.
8. If any row FAILS on the merged tree, STOP, report the failing check in a BLOCKED line with the first failing capture path: it is a real combination defect (for example I-04's workspace hook-in colliding with I-14's export path) and must be fixed before the push.
9. Delete headless profiles and temp folders after each run (disk is tight; the Windows pagefile is 171 GB).

### Order 2: resolve I-10 on top of the merged tip
1. After Order 1 is delivered, from your clone: `git checkout feature/exchange-i10-referenced-files`, `git merge feature/exchange-wave43-reprove` (merge, never rebase).
2. Resolve src/studio/architect/ArchitectSheets.tsx:
   - imports: keep BOTH `import { renderSheetPng, sheetImagePixelSize } from "./sheetImageExport.ts";` and `import { assertArchitectExternalReferencesReady } from "./externalReferences.ts";`
   - PDF export body: call `await assertArchitectExternalReferencesReady(projectSnapshot);` first, THEN the issued-drawing branch with I-14's report: `const report = issuedDrawingPdfReport(issueSnapshot, sheetId, callouts); const result = await exportIssuedDrawingPdf(issueSnapshot, sheetId, { callouts }); return { ...result, summary: ... lossSummary(report) }`. Keep both behaviours; add a test that an unready external reference refuses BEFORE any PDF is produced and that the issued PDF still carries the loss summary.
   - adversarialCancelFiles.test.ts: keep both the I-04 BCF chooser census line and your I-10 line.
3. Re-run I-10's journey (36 checks) and the D rows again if ArchitectSheets.tsx changed after the Order 1 tip (it will); same package shape as Order 1 under proof\growth\2026-10-31-i10-reprove-<ROW>\.
4. Deliver as a second DELIVERED line with the new tip sha.

### Order 3: after both are merged (the chief will message the sha)
1. I-05 LandXML: deliver its branch (feature/exchange-i05-landxml-codex1-1031, code commits c2a184cabb5df98f87c667a12531cc3cb5115a7c and 811c74cbf2...). Name the test suite file in your DELIVERED line; the chief registers it in scripts\src-test-files.json (you never edit that file).
2. Codex A finding 18: the CAD import preview omits curve objects (polylines, splines) from its counts (src/studio/architect/importPreview.ts). Note w-editor has since made X-Ray's own splines and marked polylines import as objects (waves 41 and 42), so the preview must count the real objects now: red test first, then fix, then a browser journey at both sizes.
3. Owed from review: src/studio/architect/geoJsonExchange.ts's used-id list lacks target.polylines and target.splines, and the GeoJSON panel must say polylines and splines are not exported; your T-07 re-proof README quotes a SHA-256 ending ...5713a1fc6b48... while the file's is ...5713a1f6fcb48...: correct it.
4. I-02, I-06 and I-12 stay parked (installed CAD app, geometry kernel and no install, post-v1).

## 3. Rules that apply to you (short form; the full text is in agent-brief-common.md)

- Feature branches only, no worktrees, stage explicit paths, no rebase, no reset --hard, no clean, no force-push. Every commit message ends with a line `# checkpoint: <your label>` after a blank line and the Co-Authored-By line your session gives.
- Claim files on the board before editing: `node C:\repos\xray-engine\scripts\coord\board.mjs status`, then claim (your current stale claim is for feature/exchange-i10-referenced-files). Release at delivery.
- Never edit PROFESSIONAL-A-Z-CHECKLIST.md, public\industry-coverage\*, scripts\src-test-files.json, package.json, CLAUDE.md. List new suites in your delivery.
- Install nothing without Daniel's yes.
- Evidence: red test first, deliberate break, headless browser at 1280x800 and 834x1112 green and expected-red, every capture opened and described. Jev review is pending: never claim approval.
- Report with DELIVERED, CHECKED or BLOCKED lines in C:\repos\xray-coordination\codex-outbox.md, stamped with `date "+%Y-%m-%d %H:%M"`; read C:\repos\xray-coordination\codex-inbox.md every 30 minutes.
- Your delivery refs go into the shared repo C:\repos\xray-engine (git push origin <branch>), as you did before.

## 4. Documents to keep open

- C:\repos\xray-engine\CLAUDE.md, C:\repos\xray-coordination\FINISH-LINE.md, C:\repos\xray-coordination\HANDOVER-FULL-2026-10-31.md (full structure, section 3 explains how the chief merges and pins)
- C:\repos\xray-coordination\handovers-2026-10-30\codex-1.md (older version of these orders), C:\repos\xray-coordination\CODEX-1.md
- C:\repos\xray-engine\codex-work\TOPIC-1-drawing-and-takeoff-editing.md (the I rows' neighbours) and codex-work\README.md
- Register rows: PROFESSIONAL-A-Z-CHECKLIST.md lines for I-04, I-05, I-08, I-10, I-14 and the 13 expired rows

## 5. Paste line for the codex-1 chat (Daniel pastes this)

`You are codex-1. Read C:\repos\xray-coordination\agent-brief-common.md, C:\repos\xray-coordination\handovers-2026-10-30\COMMON.md, then C:\repos\xray-coordination\handovers-2026-10-31\codex-1.md and do Order 1 first (the combined re-proof pass on merge/wave-1031f tip c5367ea5d in C:\repos\xray-engine-b0), then Order 2. Report DELIVERED or BLOCKED lines in C:\repos\xray-coordination\codex-outbox.md.`

## 6. Exact harness file names (checked present on merge/wave-1031f tip c5367ea5d)

- C-03: proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-03/browser/c03-object-snaps.mjs
- C-04: proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-04/browser/c04-chrome-audit-r4.mjs
- C-05: proof/growth/2026-10-31-c01-reprove-C-05/browser/coordinates.mjs
- C-06: proof/growth/2026-10-31-c01-reprove-C-06/browser/layers.mjs, isolate.mjs, editor-lib.mjs
- C-09: proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-09/browser/c09-chrome-retest.mjs
- C-14: proof/growth/2026-10-30-codex1-i04-expiry-reproof-C-14/browser/undo-history.mjs
- T-07: proof/growth/2026-10-30-codex1-i04-expiry-reproof-T-07/browser/t07-chrome-audit.mjs
- T-12: proof/growth/2026-10-30-codex1-i04-expiry-reproof-T-12/browser/t12-model-origin.mjs
- D-03: proof/growth/2026-10-30-exchange-i14-reproof-D-03-wave37/browser/d03-add-duplicate.mjs
- D-07: proof/growth/2026-10-30-exchange-i14-reproof-D-07-wave37/browser/d07-title-blocks.mjs
- D-08: proof/growth/2026-10-30-exchange-i14-reproof-D-08-wave37/browser/d08-viewport-scales.mjs
- D-13: proof/growth/2026-10-30-exchange-i14-reproof-D-13-wave37/browser/d13-issue-sets.mjs
- D-15: proof/growth/2026-10-30-exchange-i14-reproof-D-15-wave37/browser/d15-chrome-audit.mjs with d15-seed.mjs
