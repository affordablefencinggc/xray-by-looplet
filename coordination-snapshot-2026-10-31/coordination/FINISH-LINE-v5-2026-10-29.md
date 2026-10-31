# X-Ray finish line (version 5, 2026-10-29 16:32 Brisbane, plain ASCII)

Written by the chief (xray-engine-ad). Version 5 replaces version 4 (kept as FINISH-LINE-v4-2026-10-28.md, with its 14 owner questions). Live page on this PC: C:\repos\xray-coordination\status.html (rewritten every minute by status-page.mjs).

Integration is 9c388764 (pushed to github). EVERY CHAT: merge it before your next branch.

## Numbers (from the register at 9c388764)

- 375 rows: 59 verified and ticked, 119 partial, 176 gap, 19 dependency-blocked, 1 planned, 1 failed. 316 open; 168 of them in launch scope.
- Since version 4 (28 Oct 06:00): verified 57 -> 59 (H-01 H-02 new; H-07 H-08 went to partial for 1000x unit errors, were fixed and came back); partial 109 -> 119; gap 188 -> 176.
- The honesty pass is DONE: all 59 verified rows are proven against current code. `node scripts/proof-expiry.mjs` shows 15 of 15 pricing rows current; `node scripts/proof-expiry.mjs --register` shows 44 of 44 other ticked rows current. Every one was re-run at both sizes in the last 36 hours (by the Chrome checker, w-reprove, w-services or the chief) and cites its code commit and file list.
- From now on any merge that expires a ticked row carries its re-run, or the chief refuses it (version 4 question 13: the register-wide check becomes a merge gate).

## What merged since version 4 (all rows partial unless stated)

- Services: H-07/H-08 unit fix and all six plumbing rows re-run; HVAC H-01 H-02 (verified), H-03 H-04 H-05 H-12 H-14; fire H-09; Q-09 no-compliance-claim guard; structural S-14.
- Quality: Q-02 smoke gate in CI, Q-04 model checks, Q-07 consistency, Q-10 export sign-off, I-09 typed tables and XLSX with a formula-injection guard; the four red script tests fixed.
- Pricing: E-14 tax groups, E-15 tax basis, J-09 change events (tests), P-06 quoted-only, E-06 remove a price book with undo, E-08 assembly rates, P-05 pack, stock and delivery conditions.
- Editor: C-13, D-12, T-08, T-05 review fixes; PDF text the font cannot draw prints as ? instead of stopping the export; the roof sentence; Topic 1 review-doc corrections.
- Plan: shorthand tag review fixes; D-11 OCR of scanned pages with the bundled tesseract (nothing installed).
- 3D review (codex-b): T7 review fixes; R-03 to R-14 and U-04 evidence (Topic 3).
- Assistant: X-10 X-11 X-12 X-14 Z-08 review fixes; X-06 X-08 X-13 re-proved.
- Lifecycle: B-03 B-08 B-14 Z-10.
- UX: U-13 first screen fits, PageDown, tablet assistant bar; U-07 display scaling; U-08 drawing import status and stop; U-05 focus walk (two assistant focus defects fixed); U-02 project content in Ctrl+K.

## Waiting to merge (wave 4, next)

- w-quality feature/procurement-p04-p13 5c7e804b1: P-04 P-13 P-11 P-12 (expires the 9 E pricing rows again; the chief re-pins).
- w-services feature/ux-guide-walk 6eaefe77b (K-13, newcomer walk) and feature/ux-export-stop 703c20285 (U-08 archive export stop).

## The chats and what each does next

### Codex A (codex-t2, C:\repos\xray-engine-codex-t2): electrical N-01 to N-14
- IDLE since 2026-10-28 05:23 (no commit, no inbox reply). Until it returns, codex-b holds the electrical lane.
- When it returns: merge 9c388764, delete or commit its 260 untracked h0/h1 files, and coordinate with codex-b through the inbox before touching src/studio/industries/electrical.

### Codex B (codex-b, C:\repos\xray-engine-codex-b): electrical now, then 3D follow-ups
- Topic 3 (R-03 to R-14, U-04) is merged; its register wording is being written by the chief.
- Now: electrical, starting with N-14 (equipment revisions in the summary CSV, JSON, HTML and manifest; the Walk 48 manifest line), then N-04, then a small-fixes branch (N-03 table fit and voltage-drop scroll, N-09 terminal reuse), then N-03 N-09 N-02 N-12 N-05 N-06 N-01 N-13 N-08 N-07 N-10 N-11.
- Branch from 9c388764, claim src/studio/industries/electrical, run the real npx tsc --noEmit and commit its log, DELIVERED line as before.

### Codex Chrome (chrome-qa, C:\repos\xray-engine-codex-chrome): independent checking, builds nothing
- Daniel said yes (2026-10-28) to npm ci from package-lock.json in your own clone only; your borrowed node_modules link made every PDF preview fail (BLOCKED_ENVIRONMENT). Fix that first.
- Then, on 9c388764: (1) re-run D-04, D-14, T-12, the shed journey and Ruffles pages 9 and 20 (all blocked by the environment last time); (2) check this wave's merged work from the first screen: H-07/H-08 figures (0.0015 m3/s for 120 m2 at 45 mm/h; 1.02 m of head per 10 kPa of water), E-14 (AUD 4650 = 1650 + 3000), E-15 (Choose tax basis), U-13 (all six steps above the fold at 1280x800), the D-12 callouts in the issued PDF set, D-11 OCR on a scanned page; (3) a fresh pass of the builder's journey.
- Check every number against a hand calculation, not only that it appears. Record the commit you tested in every result. Never edit the register or add files outside proof/growth on your branch.

### w-editor (Claude, xray-engine-36): drawing editor
- Next: C-07 with U-10 (check the board: ArchitectWorkspace.tsx, ArchitectInspector.tsx, TakeoffItemsView/Panel, store.ts), then C-12, C-08, C-06, D-12's remaining boundaries, C-05, C-01 with C-02, C-10, C-11.

### Chief's Claude workers
| Worker | Next |
|---|---|
| w-services | waits for its next lane (the w-ux rows left need accounts, a touch device or Daniel) |
| w-quality | procurement lane done; next lane from the chief |
| w-plan | D-11 done; next from the chief |
| w-reprove | honesty pass done (28 rows on 28 Oct, 26 rows on 29 Oct); on call for re-runs |
| w-assistant, w-lifecycle | done; on call |

## Hot files

| Files | Who edits them |
|---|---|
| src/studio/store.ts, Studio.tsx, TakeoffItemsView.tsx, TakeoffItemsPanel.tsx | by claim; a Studio.tsx change expires T-01 T-09 D-02: re-run them in the same branch |
| architect/ArchitectWorkspace.tsx, ArchitectInspector.tsx, architect.css, architect/exchange.ts | the editor (w-exchange takes exchange.ts after the editor's C-01 and C-02) |
| src/studio/pricing/PriceBookPanel.tsx, priceBooks.ts | one branch at a time; a change expires the 9 E pricing rows: deliver with the list, the chief re-pins |
| the 3D viewers | codex-b |
| engine/python/xray/plan_trace.py, opening_tags.py | w-plan |
| src/studio/industries/electrical | codex-b until codex-t2 returns |
| the register, public/industry-coverage, scripts/src-test-files.json, rows.mjs | the chief only |

## Daniel's decisions

- 2026-10-28 05:25: (1) free self-hosted sign-in (better-auth, pglite, pg), no paid service; (2) no live search credential, those P and X rows stay parked; (3) OCR: no install (the bundled tesseract.js is used); (4) the ticked rows not proven current are re-run and re-pinned (done); (5) a Jev model review receipt is not approval; (6) no imperial scales (REPLACED 2026-10-29: both, metric default); (7) scheduled doors in walls drawn without a gap are not placed; (8) roof fitted to the footprint unchanged.
- 2026-10-28: npm ci from package-lock.json allowed in each worker clone and in the Chrome checker's clone; nothing else is installed without asking.

- 2026-10-29 (answers to version 5's questions):
  1. Units: BOTH metric and imperial, metric by default (this replaces decision 6 of 28 Oct). U-11 is built by w-services.
  2. S-02, S-03, S-13 go to milestone 2.
  3. Remove the https://grok.com/grok-app-builder/extensions.js injection from every page (w-plan).
  4. Stormwater flows stay in m3/s (the default).
  5. Embed a Unicode font in the drawing PDFs so macrons and other characters print; Daniel approved adding @pdf-lib/fontkit (only that package) to package.json and package-lock.json (w-editor).
  6. Build keyboard point placement for measuring and drawing (U-05) (w-quality).
- The 14 questions of version 4 keep their defaults (see FINISH-LINE-v4-2026-10-28.md).

## Rules for every lane (full text: agent-brief-common.md)

Feature branches only, no worktrees; claim files on the board before editing; stage explicit paths; tests first and red; headless browser proof at 1280x800 and 834x1112 with real pointer and keyboard events, a green and an expected-red run, every capture read, every number hand-checked; node scripts/proof-expiry.mjs and --register before every delivery, and re-run any ticked row you expire in the same branch; never edit the chief's files; ask Daniel before installing anything; synthetic or public sample drawings only; Jev review is pending; no production, native or hardware claims. Codex lanes deliver with DELIVERED (or CHECKED) lines in codex-outbox.md; Claude lanes report to xray-engine-ad by SendMessage. Stamp every line with `date '+%Y-%m-%d %H:%M'`.
