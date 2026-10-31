# X-Ray finish line (version 6, 2026-10-29 23:20 Brisbane, plain ASCII)

Written by the chief (xray-engine-ad). Version 6 replaces version 5 (kept as FINISH-LINE-v5-2026-10-29.md). Live pages on this PC: C:\repos\xray-coordination\status.html (team, every minute) and C:\repos\xray-coordination\progress.html (overall progress and the photo timeline).

Integration is 51e2de37 (pushed to github, wave 12). EVERY CHAT: merge it before your next branch.

## Numbers (from the register at 51e2de37)

- 375 rows: 64 verified and ticked, 129 partial, 162 gap, 19 dependency-blocked, 1 failed. 311 open (17.1% complete).
- Since version 5 (9c388764): verified 59 -> 64 (X-07 X-11 X-12 X-14 in wave 11, plus F-02 in wave 5); partial 119 -> 129; gap 176 -> 162.
- All 64 verified rows are proven against current code: `node scripts/proof-expiry.mjs` 19 of 19 pricing-package rows current; `--register` 45 of 45 other ticked rows current. Any merge that expires a ticked row carries its re-run (the chief re-pins the pricing package himself).
- Rate: 9 rows verified in the last 7 days (1.29 a day). The countdown in CLAUDE.md is a lower bound; gap rows need features.

## Waves merged since version 5

- Wave 4 to 10 (29 Oct afternoon and evening): procurement P-04 P-11 P-12 P-13; K-13 newcomer walk; F-01 to F-14 field lane (F-02 verified); U-11 imperial (metric default); Unicode PDF font (@pdf-lib/fontkit); C-07 U-10; T-14 T-15; X-07 X-10 X-11 X-12 X-14 Z-08; B-05 B-09 B-11 V-01 V-03 Z-07 Z-09 Q-12; N-14; I-10 I-13 I-14; PDF fonts in quotes, cost plans and HVAC.
- Wave 11 (bdf0a98c): U-05 Design keyboard placement; Codex A findings 2-4 fixed (H-04 H-09 S-14); C-08 move, rotate, scale and copy (gap to partial); E-06 removal history; B-02 save status across modules; X-07 X-11 X-12 X-14 ticked; 20 re-pins.
- Wave 12 (51e2de37): N-04 N-03 N-09 (codex-b); quote PDF total rule (w-editor); E-15 percentage preliminaries and the quote review total (w-quality); I-10 checks the stored bytes (Codex A finding 5); R-11 Design option compared in 3D (gap to partial); 10 re-pins.

## Open review findings (Codex A, review-2026-10-29\codex-t2.md), all assigned

| Finding | Row | Severity | Who |
|---|---|---|---|
| 10 token cap can be exceeded by the input estimate | X-11 (verified) | Medium | w-assistant, first; if no bound truly holds, X-11 goes back to partial |
| 7 rejection can miss the journal after a compare-and-swap conflict | X-12 (verified) | Medium | w-assistant |
| 11 forged base hash overwrites an office edit | F-14 | Medium | w-field, first |
| 6 records adapter trusts metadata hashes | F-06 F-11 | Medium | w-field |
| 8 malformed EXIF offset refuses a valid photo | F-07 | Low | w-field |
| 9 restore preview wording for absent records | B-09 | Low | w-lifecycle |
| 12 one currency/tax group split when source precision differs | E-15 | Low | w-quality (stopped until its limit resets) |
| 13 EXIF offset +14:30 accepted beyond the stated range | F-07 | Low | w-field, with T-02 |
| 14 aggregate cents converted to unsafe JavaScript numbers | E-14 | Low | w-quality (stopped until its limit resets) |

Update 2026-10-30: findings 6, 7, 8, 10 and 11 are fixed and merged (waves 13a and 14); X-11 went back to partial (finding 10). Integration is 8ed455d9 (wave 14): 66 verified, 131 partial, 158 gap.

Each is written on its row as "Open review finding". The draft quote PDF total (it leaves out preliminaries) is also open on E-13; the chief decided the draft prints the composed breakdown (w-quality).

## The chats and what each does next

### Codex A (codex-t2): independent review
- Findings 1-11 delivered and assigned. Next: review 07a71cc8..bdf0a98c (wave 11), then bdf0a98c..51e2de37 (wave 12), the same way (source, README claims, register text; CHECKED line in the outbox).

### Codex B (codex-b, C:\repos\xray-engine-codex-b-electrical): electrical
- N-04 N-03 N-09 merged. Now N-02 (zero diversity factor), then N-12 N-05 N-06 N-01 N-13 N-08 N-07 N-10 N-11. Branch from 51e2de37.

### Codex Chrome (chrome-qa): independent checking, builds nothing
- Test on 51e2de37: the Estimate quote review (line totals hidden when they are not the estimate total), an issued quote PDF with preliminaries (E-15), Design keyboard placement (U-05), C-08 transforms, R-11 option comparison. Ruffles page 20 FAIL is assigned to w-plan.

### w-editor (Claude, xray-engine-36): drawing editor
- C-12 part 1 delivered (c5d248f88, accepted for wave 13). Now the first-unused names for roofs, slabs, door/window marks and grid labels on a branch from c5d248f88, then one re-run of C-03 C-04 C-09 C-14 T-07 T-12 D-07 on the final tip; one delivery. Then C-06, D-12's remaining boundaries, C-05, C-01 with C-02, C-10, C-11.

### Chief's Claude workers
| Worker | Now | Next |
|---|---|---|
| w-quality | draft quote PDF prints the composed breakdown and total (from 05937e5d) | E-14 forecast of final cost |
| w-assistant | Codex A findings 10 (X-11) and 7 (X-12) | refused-row title (parked, nearly done) |
| w-field | Codex A findings 11, 6, 8 | T-02 stretched scans with T-06 trade packages (parked at 19d77496), delivered together |
| w-services | R lane (feature/review3d-rows) merged up to 05937e5d, R-01 R-02 re-pinned, designed-model PNG footer | R-12 federation overlay |
| w-lifecycle | Z-05 licence inventory, Z-01 build identity, Q-11 reproduced build (Z-13 re-run); STOPPED until 2 Nov 22:00 (account limit) | Codex A finding 9 (B-09 preview); then make saveStateOf's two-module label match the header's "Not saved: 2 parts need attention" and update ownerJourney.test.ts (its claim) |
| w-plan | Ruffles page 20 (3D route stuck on Tracing; shorthand tags 12-30asw, 30-30roller door) | the T-09 blob: ERR_FILE_NOT_FOUND flake in DocumentPreview |

## Hot files

| Files | Who edits them |
|---|---|
| src/studio/store.ts, Studio.tsx, TakeoffItemsView.tsx, TakeoffItemsPanel.tsx | by claim; a Studio.tsx change expires T-01 T-09 D-02: re-run them in the same branch |
| architect/ArchitectWorkspace.tsx, ArchitectInspector.tsx, model.ts | w-editor (C-12); an ArchitectInspector.tsx change expires D-07 |
| src/studio/pricing/* (PriceBookPanel.tsx, priceBooks.ts, quotePdf.ts, estimateComposition.ts) | w-quality, one branch at a time; a change expires the 9 E pricing rows and E-03: deliver with the list, the chief re-pins |
| the 3D viewers (SourceBuildingViewer.tsx, ModelReviewControls.tsx, modelViewSnapshot.ts) | w-services; SourceBuildingViewer.tsx expires R-01 R-02 |
| engine/python/xray/plan_trace.py, opening_tags.py | w-plan |
| src/studio/industries/electrical | codex-b |
| src/studio/industries/construction | w-field |
| src/studio/assistant | w-assistant |
| the register, public/industry-coverage, scripts/src-test-files.json, rows.mjs | the chief only |

## Daniel's decisions

- 2026-10-28 05:25: (1) free self-hosted sign-in (better-auth, pglite, pg), no paid service; (2) no live search credential, those P and X rows stay parked; (3) OCR: no install (the bundled tesseract.js is used); (4) the ticked rows not proven current are re-run and re-pinned (done); (5) a Jev model review receipt is not approval; (6) no imperial scales (REPLACED 2026-10-29: both, metric default); (7) scheduled doors in walls drawn without a gap are not placed; (8) roof fitted to the footprint unchanged.
- 2026-10-28: npm ci from package-lock.json allowed in each worker clone and in the Chrome checker's clone; nothing else is installed without asking.
- 2026-10-29: (1) units BOTH metric and imperial, metric by default; (2) S-02 S-03 S-13 to milestone 2; (3) remove the grok extensions.js injection; (4) stormwater stays m3/s; (5) Unicode font in PDFs, @pdf-lib/fontkit approved (only that package); (6) keyboard point placement (built, wave 11).
- Chief's call 2026-10-29 (Daniel may overrule): the draft quote PDF prints the composed breakdown and the same total as the issued quote, since a customer can receive the draft.
- The 14 questions of version 4 keep their defaults (see FINISH-LINE-v4-2026-10-28.md).

## Rules for every lane (full text: agent-brief-common.md)

Feature branches only, no worktrees; claim files on the board before editing; stage explicit paths; tests first and red; headless browser proof at 1280x800 and 834x1112 with real pointer and keyboard events, a green and an expected-red run, every capture read, every number hand-checked; node scripts/proof-expiry.mjs and --register before every delivery, and re-run any ticked row you expire in the same branch; never edit the chief's files; ask Daniel before installing anything; synthetic or public sample drawings only; Jev review is pending; no production, native or hardware claims. Codex lanes deliver with DELIVERED (or CHECKED) lines in codex-outbox.md; Claude lanes report to xray-engine-ad by SendMessage. Stamp every line with `date '+%Y-%m-%d %H:%M'`.
