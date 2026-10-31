# X-Ray finish line (version 4, 2026-10-28 06:00 Brisbane, plain ASCII)

Written by the chief (xray-engine-ad) at Daniel's request. Page with paste-in messages: https://claude.ai/artifact/PYqC3g3tKRv8yk2MYtiyeJ
Version 4 replaces versions 1 to 3. It comes from a row-by-row inventory of all 318 open rows at commit 9d401ccd (28 readers, three independent planners, a judge; every open row placed exactly once: 144 in lanes, 174 unassigned with a reason). Integration is 13f9cbe0 at the time of writing.

## Numbers

- 375 rows: 55 ticked, 111 partial (H-07 and H-08 put back 06:30), 188 gap, 19 dependency-blocked, 1 planned, 1 failed. 318 open; 170 in launch scope.
- Of the open rows: 113 build-large, 76 build-small, 67 engine-sized, 51 blocked, 11 proof-only.
- Of the 57 ticked rows only 15 are proven current (16 expired, 25 with no code pin). Note: rows whose text says "Code commits" (plural) are read as unpinned by the register-wide check today; the chief fixes that parser.

## The finish line

- Milestone 1 (launch scope B C D E F H I N P Q R S T U X Z, 170 open rows): each of the 140 launch rows in a lane is verified, or partial with its remaining limit accepted by Daniel in writing; each of the other 30 launch rows has Daniel's decision written in the register (mostly engine-sized: the structural solver and design checks S-01 S-04 to S-12, clash Q-06, benchmarks Q-08; live supplier search P-01 P-02 P-03 P-07 P-09 P-10 X-09; post-launch formats and connectors I-05 I-06 I-07 I-11 I-12; B-06; Z-06; X-01 X-03 X-04 X-05).
- Alongside: the honesty pass. The 41 ticked rows not proven current are walked by the Chrome checker, re-run and re-pinned by their lanes, or put back to partial if they fail. Any merge that expires a ticked row carries its re-proof, or the chief refuses it.
- Milestone 2: the 148 rows outside launch scope plus the engine-sized launch rows. Accounts (A rows) start late in milestone 1 on the free self-hosted sign-in already in the project (Daniel's decision 1).

## The chats

### Codex A (codex-t2, clone C:\repos\xray-engine-codex-t2): electrical
- Rows: N-01 to N-14. (HVAC, plumbing, fire and structural moved to the chief's w-services worker.)
- Order: N-14 (equipment revisions in the summary CSV, JSON, HTML and manifest; the Walk 48 manifest line), N-04, a small-fixes branch (N-03 table fit and voltage-drop scroll, N-09 terminal reuse), then N-03 N-09 N-02 N-12 N-05 N-06 N-01 N-13 N-08 N-07 N-10 N-11, then one desktop and tablet pass.
- Every turn: merge the integration tip first, release stale claims, claim src/studio/industries/electrical.

### Codex B (codex-b, clone C:\repos\xray-engine-codex-b): 3D review
- Rows: R-03 to R-14, U-04.
- Order: first the fix branch for the independent review of T7 (C:\repos\xray-coordination\review-2026-10-28\codex-b.md and codex-b-restore.md: the Plan-view PNG note mismatch and plan-view recording, the restore that deletes omitted price books and sheet organisation, the undisclosed rows.mjs edit, the uncited 137/137 counts); then R-09 (finish, re-prove R-01 in the same branch), R-04, R-03, R-10, R-05, R-06 (with the MagicPencilDraftsman.ts transparency fix), R-08, R-07, R-14, R-11, R-12, R-13, U-04.
- Jev: a model review receipt is not approval (Daniel, 2026-10-28).

### Editor (xray-engine-36, w-editor): drawing editor
- Rows: C-07 with U-10, C-12, C-08, C-06, D-12, C-05, C-01 with C-02, C-10, C-11, plus the review fixes for C-13, D-12, T-08 and T-05 (C:\repos\xray-coordination\review-2026-10-28\w-editor.md).
- Changed: T-02, T-05, T-06, T-08, T-14, T-15 move to the chief's w-takeoff worker.
- Order: review fixes; C-07 with U-10 (selection module with hit tests for every entity kind, batch edits showing mixed values, the affected-items preview w-takeoff will reuse; fix the Design objects heading count); then C-12, C-08, C-06, D-12's remaining boundaries, C-05, C-01 with C-02, C-10, C-11.

### Codex Chrome (board name chrome-qa, clone C:\repos\xray-engine-codex-chrome, branch feature/chrome-checklist-audit): independent checking, builds nothing
- Order: (1) the honesty pass on the 16 expired ticked rows (C-04 C-09 E-03 H-06 H-07 H-08 H-10 H-11 H-13 Q-01 T-04 T-07 T-12 D-04 D-14 D-15): PASS, REGRESSION or HARNESS-ONLY DRIFT at both sizes; (2) today's merged work from the first screen (C-13, D-12 including a PDF bubble link, T-05 CSV, R-07 R-08, U-09, B-12 B-13, glazing windows Ruffles p9, shorthand tags p20); (3) the builder's journey with the public shed plan and Ruffles set.
- Reports: one line per result in chrome-findings.md; captures under proof/growth/2026-10-28-chrome-audit-<target>/ on its branch; a CHECKED line in codex-outbox.md per set. Never edits product code, the register or the test manifest; asks Daniel before npm ci or any install; headless only, port 8135.

## The chief (xray-engine-ad) and its workers (about six at a time, each in its own clone C:\repos\xray-engine-w-<name>)

| Worker | Covers | Rows |
|---|---|---|
| chief | merges, register, pins, honesty pass, proof expiry | C-13 (wording), Z-12, Z-14 |
| w-plan | open a plan, see it in 3D (Topic 4); OCR of scanned sheets | D-11 |
| w-takeoff | set the scale and measure | T-02 T-05 T-06 T-08 T-14 T-15 |
| w-pricing | price books on measured quantities, cost to complete, build-ups | E-06 E-08 E-14 E-15 J-09 P-05 P-06 P-08 |
| w-procurement | product matching, RFQs, purchase orders, lead times | P-04 P-11 P-12 P-13 |
| w-quality | screen smoke gate, model checks, consistency, sign-off | Q-02 Q-04 Q-07 Q-10 I-09 |
| w-exchange | imports and exports with loss reports, DXF and IFC readback | I-01 I-03 I-04 I-08 I-10 I-13 I-14 Q-05 |
| w-lifecycle | save, copy, bin, backup, restore, crash, storage on one device | B-02 B-03 B-05 B-08 B-09 B-11 B-12 B-13 B-14 Q-12 Z-09 V-01 V-03 |
| w-field | the construction worksheet bound to the project's records | F-01 to F-14, P-14 |
| w-services | HVAC, plumbing, fire and structural draft worksheets (incl. re-running the six plumbing rows H-06 H-07 H-08 H-10 H-11 H-13) | H-01 to H-05 H-09 H-12 H-14 Q-09 S-02 S-03 S-13 S-14 |
| w-assistant | AI boundaries, diagnostics without secrets, support | X-07 X-10 X-11 X-12 X-14 U-14 Z-08 Z-11 |
| w-ux | fewer layers, clear choices: validation, command list, onboarding, units, scaling | U-01 U-02 U-03 U-05 to U-09 U-11 to U-13 K-13 |
| w-release | build identity, licences, reproducible build, install | Z-01 to Z-05 Z-07 Z-10 Q-11 Q-13 I-02 |

## Hot files

| Files | Who edits them |
|---|---|
| src/studio/store.ts, Studio.tsx, TakeoffItemsView.tsx, TakeoffItemsPanel.tsx | w-takeoff (and the editor for selection hooks, by claim) |
| architect/ArchitectWorkspace.tsx, ArchitectInspector.tsx, architect.css, architect/exchange.ts | the editor (w-exchange takes exchange.ts after the editor's C-01 and C-02) |
| src/studio/pricing/PriceBookPanel.tsx | w-pricing only, one branch at a time (a change expires about 14 verified rows) |
| the 3D viewers | Codex B only |
| engine/python/xray/plan_trace.py, opening_tags.py | w-plan only |
| src/studio/industries/electrical | Codex A; the other trade folders: w-services; construction: w-field |
| the register, public/industry-coverage, scripts/src-test-files.json, rows.mjs | the chief only |

## Daniel's decisions (2026-10-28 05:25)

1. Sign-in and teams: something free: the open-source self-hosted sign-in already in the project (better-auth, pglite, pg). No new package, no paid service.
2. Live supplier search credential: none; those P and X rows stay parked.
3. OCR: no install (see new question 1).
4. The 41 ticked rows not proven current: re-run and re-pin this week; failures go back to partial.
5. A Jev model review receipt is not approval.
6. Imperial scales: not supported.
7. Scheduled doors in walls drawn without a gap: not placed.
8. Roof fitted to the footprint: unchanged.

## New questions for Daniel (the safe default stands until he answers)

1. D-11 OCR: tesseract.js and its English data already ship with the app, so using them installs nothing. Default: use the bundled OCR.
2. Engineering worksheets (N, H, S) tick with "no standard encoded, qualified review outstanding, not a compliance tool" in each row, as H-06 to H-13 did. Default: yes.
3. Structural solver and design checks, clash checking, engineering benchmarks: milestone 2. Default: yes.
4. Install campaign over the normal app, or a clean Windows machine? Default: no install; those rows keep a no-native claim; Q-13 stays failed.
5. A hand-written app-shell service worker for offline web use (B-05, F-01). Default: yes.
6. A typed name labelled "typed, not verified" counts as checker, releaser or approver until sign-in exists. Default: yes.
7. A scripted stand-in provider counts as proof for the AI rows, with "no live model" stated. Default: yes.
8. X-01 X-03 X-04 X-05 (plugin host, custom fields and stages, user rules, job queue): after launch. Default: yes.
9. I-05 I-06 I-07 I-11 I-12 B-06 Z-06: after launch. Default: yes.
10. C-13: ten project-wide mark-role styles satisfy "plot output matches declared styles". Default: yes, ticked as role-level after its review fixes land.
11. Installs for independent checking (desktop IFC app, BCF viewer, axe-core, a screen reader). Default: none.
12. No automatic bin purge; conversations not copied in duplicates; old backups inspect-only. Default: yes.
13. The screen smoke gate and the register-wide expiry check become required merge gates (the register-wide one after the honesty pass). Default: yes.
14. Accounts start late in milestone 1 on the free sign-in; the old site-layout branch stays parked. Default: yes.

## Rules for every lane (full text: agent-brief-common.md)

Feature branches only, no worktrees; claim files on the board before editing; stage explicit paths; tests first and red; headless browser proof at 1280x800 and 834x1112 with real pointer and keyboard events, a green and an expected-red run, every capture read; node scripts/proof-expiry.mjs before every delivery, and re-prove any ticked row you expire in the same branch; never edit the chief's files; ask Daniel before installing anything; synthetic or public sample drawings only; Jev review is pending; no production, native or hardware claims. Codex lanes deliver with DELIVERED (or CHECKED) lines in codex-outbox.md; Claude lanes report to xray-engine-ad by SendMessage. The chief re-gates and merges.
