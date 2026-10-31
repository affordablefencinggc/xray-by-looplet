# X-Ray finish line (version 7, 2026-10-30 08:28 Brisbane, plain ASCII)

Written by the chief (xray-engine-ad). Version 7 replaces version 6 (kept as FINISH-LINE-v6-2026-10-29.md). Live pages on this PC: C:\repos\xray-coordination\status.html (team, every minute) and C:\repos\xray-coordination\progress.html (overall progress and the photo timeline).

Integration is bb4a28cab (pushed to github, wave 46: C-08 copy to another level; wave 45: D-12 section target; wave 44: D-12 default viewports; wave 42: C-01 polyline mark; wave 41: C-02 spline import; wave 40: D-12 undo-of-move boundary; wave 39: Codex A findings 15-17 fixed; wave 38: C-11 parameters partial; wave 37: R-12 GLB; wave 36: C-10 blocks verified; 76 verified). EVERY CHAT: merge it before your next branch. Per-chat handovers: C:/repos/xray-coordination/handovers-2026-10-30/ (one file per chat, COMMON.md for the shared rules). FULL HANDOVER FOR A NEW IDE: C:/repos/xray-coordination/HANDOVER-FULL-2026-10-31.md (copy in the repo: C:/repos/xray-engine/HANDOVER-CHIEF-2026-10-31.md).

## Numbers (from the register at wave 26)

- 375 rows: 70 verified and ticked, 129 partial, 156 gap, 19 dependency-blocked, 1 failed. 305 open (18.7% complete).
- Since version 6 (51e2de37, wave 12): verified 64 -> 70 (R-06 R-10 R-13 in wave 13a; T-02 T-06 in wave 15; R-05 in wave 24; I-09 in wave 26; X-11 went back to partial in wave 14 after review finding 10); gap 162 -> 156.
- Every ticked row is proven against current code: `node scripts/proof-expiry.mjs` for the 18 pricing-package rows and `--register` for the 52 others. Any merge that expires a ticked row carries its re-run.
- Rate: 15 rows verified in the last 7 days (2.14 a day). Countdown (lower bound, gap rows need features): about 2027-03-21 for everything.

## Waves merged since version 6

- 13a (3d714f1b): draft quote PDF prints the composed total; E-14 forecast; field review fixes (findings 6 8 11); R-06 R-10 R-13 verified; C-12 attached dimensions; first-unused names.
- 14 (8ed455d9): X-11 back to partial (finding 10), X-12 (finding 7), X-08 refused-row title, Ruffles page 20 traced and kept.
- 15-18 (418c96e9): T-02 and T-06 verified; D-12 callout spacing; T-05 area basis; held takeoff items cannot be priced.
- 19-22: I-13 design-restore preview (codex-1); T-15 classifications in use cannot be removed; T-05 basis line; B-02 bill of materials and recipes save status.
- 23-25 (b614b730): save chip follow-up; R-05 verified (real pointer picks on every kind of part); an authored design records, keeps and restores a view (R-07 R-08 stay partial).
- 26 (9253473d): I-09 typed CSV and XLSX exports VERIFIED; I-07 anchored GeoJSON (gap to partial); N-08 N-10 N-11 I-01 I-03 re-checked; 18 ticked rows re-pinned.

## Open review findings (Codex A, review-2026-10-29\codex-t2.md)

| Finding | Row | Severity | Who |
|---|---|---|---|
| 9 restore preview wording for absent records | B-09 | Low | w-lifecycle (restarted 30 Oct) |
| 12 one currency/tax group split when source precision differs | E-15 | Low | w-quality (restarted 30 Oct) |
| 14 aggregate cents converted to unsafe JavaScript numbers | E-14 | Low | w-quality (restarted 30 Oct) |

Findings 1-8, 10, 11 and 13 are fixed and merged. The quote PDF long-label overprint (E-13, E-15) is fixed on w-quality's branch, proof in progress.

## The chats and what each does next

### Codex A (codex-t2): independent review
- Idle since its last report. Next: review 418c96e9..9253473d the same way (source, README claims, register text; CHECKED line in the outbox). Needs Daniel's paste to resume.

### Codex B (codex-b): electrical
- N-08 N-10 N-11 re-checked (wave 26). Now N-02 re-proof, then its remaining N rows.

### Codex C (chrome-qa): independent checking, builds nothing
- Idle since 01:32. Next: test on 9253473d: I-09 XLSX downloads (takeoff, priced worksheet, quote handover), I-07 GeoJSON import and export, the Render page design view (wave 25). Needs Daniel's paste to resume.

### Codex 1 (codex-1): imports and exchange (I)
- Wave 26 merged I-01 I-03 I-07 I-09. Next: I-08 (embedded sheet font, real clipping and transparency, PNG export), I-14 (loss reports for DWG, IFC, PDF), then I-04 BCF, I-05 LandXML, I-10 referenced files (model.ts now released by w-editor; additive field only). Blocked: I-02 (needs the installed Windows CAD app), I-06 (needs a geometry kernel; no install), I-12 (post-v1).

### w-editor (Claude, xray-engine-36): drawing editor
- Wave 28 merged C-06 layers, C-05 origins (verified), C-01/C-02 polylines and splines. Now: a C-06 Isolate and Show all browser scenario (ticks C-06), then issue snapshots and the revision delta carry polylines, splines and layers (re-run D-13 D-15; clears their open defect). Then the polyline and spline editor moves into the right-hand inspector (re-run D-07); then D-12, C-10, C-11.

### Chief's Claude workers
| Worker | Now | Next |
|---|---|---|
| w-field | done: Show my design button and components record a view (wave 27, R-07 R-08 verified) | free |
| w-quality | (restarted) quote PDF label wrap proof; findings 12 and 14; E-08 | deliver once |
| w-lifecycle | (restarted) Z-05 Z-01 Q-11 proofs, Z-13 re-run; finding 9; saveStateOf label | deliver once |
| w-services | (restarted) R-12 federated models proof | R-03 R-09 remaining |
| w-plan | (restarted) framing names a too-tall opening instead of a 422 | - |
| w-assistant | (restarted) support report and ticket: U-14 Z-11 Z-08, one button, nothing sent | X-10 |

## Hot files

| Files | Who edits them |
|---|---|
| src/studio/store.ts, Studio.tsx, TakeoffItemsView.tsx, TakeoffItemsPanel.tsx | by claim; a Studio.tsx change expires T-01 T-09 D-02; a takeoff items change expires T-03 T-06 T-09 T-10 T-11 T-13: re-run them in the same branch |
| architect/model.ts, ArchitectWorkspace.tsx, ArchitectInspector.tsx | w-editor until its delivery; codex-1 next (additive) |
| src/studio/pricing/* | w-quality, one branch at a time; a change expires the pricing-package E rows and E-03: the chief re-pins |
| the 3D viewers (SourceBuildingViewer.tsx, SourceModelViewer.tsx, modelViewSnapshot.ts) | w-field now; SourceBuildingViewer.tsx expires R-01 R-02 |
| src/studio/industries/electrical | codex-b |
| src/studio/industries/construction | w-field |
| the register, public/industry-coverage, scripts/src-test-files.json, rows.mjs | the chief only |

## Daniel's decisions

- 2026-10-28: free self-hosted sign-in (better-auth); no live search credential; no OCR install; re-pin ticked rows; a Jev receipt is not approval; doors in unbroken walls not placed; roof unchanged.
- 2026-10-29: metric AND imperial (metric default); S-02 S-03 S-13 to milestone 2; remove the grok extensions.js injection; stormwater m3/s; @pdf-lib/fontkit approved; keyboard point placement.
- npm ci from package-lock.json allowed in each worker clone; nothing else is installed without asking.
- Chief's calls (Daniel may overrule): the draft quote PDF prints the composed breakdown and total; held overlap items cannot be priced; "Keep my quantity" stays; walls stay at the assumed height for tall roller doors and the framing names the opening; I-09's T-06 harness may read CSV with an RFC 4180 reader (numbers are now unquoted).

## Waiting on Daniel

1. Is the bundled Ruffles plan (public/models/ruffles) acceptable as a sample in proof captures? It shows a real lot address and names.
2. Paste "continue" into Codex A and Codex C (both idle).

## Rules for every lane (full text: agent-brief-common.md)

Feature branches only, no worktrees; claim files on the board before editing; stage explicit paths; tests first and red; headless browser proof at 1280x800 and 834x1112 with real pointer and keyboard events, a green and an expected-red run, every capture read, every number hand-checked; node scripts/proof-expiry.mjs and --register before every delivery, and re-run any ticked row you expire in the same branch; never edit the chief's files; ask Daniel before installing anything; synthetic or public sample drawings only; Jev review is pending; no production, native or hardware claims. Codex lanes deliver with DELIVERED (or CHECKED) lines in codex-outbox.md; Claude lanes report to xray-engine-ad. Stamp every line with `date '+%Y-%m-%d %H:%M'`.
