# T-14 TICK-READY (worker wk-t14z, 2026-11-11)

T-14 is not in `proof/growth/2026-10-22-az-pricing-rows/rows.mjs` (grep finds no entry), so the tick is the register row only.

## 1. Register: change the row's checkbox and state

In `PROFESSIONAL-A-Z-CHECKLIST.md`, row T-14 (line 448 at `bcc4fc12c`):

- `- [ ] **T-14 Bulk edit, undo and recovery**` becomes `- [x] **T-14 Bulk edit, undo and recovery**`
- `State: partial (w-quality 2026-10-29; Jev review pending).` becomes
  `State: verified (2026-11-11, see the Verified update at the end of this row; earlier text below is history; Jev review pending).`

## 2. Register: append at the end of the row (one paragraph, same line)

 Verified update 2026-11-11 (wk-t14z, tick-prep; Jev review pending): the one named limit is answered by the owner (question 76, 2026-11-10: "Undo for the current session is enough"). Read with that answer the whole sentence holds for the six batch operations the takeoff offers: each batch restores all its affected quantities and associations with one Undo in the session, and the saved work is exact after a reload. The 2026-11-06 journey (`t14-batch.mjs` with `t14-lib.mjs`, copied unchanged, git blobs equal) was re-run on the integration tip `bcc4fc12c` with my own development server, headless Chromium, real clicks and keys: PASS at desktop 1280x800 and tablet 834x1112, 6 scenarios and 54 checks per size (S1 6, S2 17, S3 13, S4 7, S5 5, S6 6), 34 captures, 0 browser errors, `source.changes` empty; 102 of 108 check texts equal word for word to 2026-11-06, the other 6 differ only in time-bearing hashes compared within their own run. The session-undo checks (S1, S2, S3, S4, S6) and the reload and restore checks (S1, S2, S3, S5, S6) pass at both sizes. Red with no source edit, one rewritten module served through a Playwright route at both sizes (12 times each): undo and redo skipping the takeoff part of a step turns exactly S2, S3 and S4 red at their undo checks; the saved project read back without its assignments turns S1, S2, S4 and S6 red at their reload checks, both as predicted in writing beforehand; the second break also stopped S5's restore in a fresh profile (written down as not predicted) and left S3 green (its reload check reads only the stored bytes). Not verified: undo surviving a reload (not required, answer 76); thousands of runs by clicking (no choose-all control, owner question 80); a browser group Delete of areas and markers and an unassign in the browser (unit tests and the 2026-11-06 random probe only); the refused-undo-after-a-later-change case (unit test only); split and merge carrying an item assignment (owner question 53, open); imperial display of the preview words; the production build, a real phone or tablet, an installed app, production, Jev. Phone width looked at as plain 390x844 and 820x1180 touch viewports, look only (the multi-view frame cannot host this app headless). Code commit `bcc4fc12c`. Code: `src/studio/store.ts`; `src/studio/removeSelectionGate.test.ts`; `src/studio/takeoffBulkCounted.ts`; `src/studio/takeoffBulkCounted.test.ts`; `src/studio/TakeoffItemsPanel.tsx`; `src/studio/TakeoffItemsView.tsx`; `src/studio/takeoffBulk.ts`; `src/studio/takeoffBulk.test.ts`; `src/studio/takeoffTrades.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffClassification.ts`; `src/studio/tracing.ts`; `src/studio/persistence.ts`. Proof: `proof/growth/2026-11-11-t14-tick/README.md`.

(`persistence.ts` is added to the Code list because the new reload red run rewrites it; drop it if the chief prefers the 2026-11-06 list unchanged.)

## 3. Then

- Counts: verified 100 -> 101 (or more with the other rows of the wave), partial 109 -> 108; the reconciliation line and the ticked list as usual.
- `node planning/professional-coverage/generate.mjs` regenerates `public/industry-coverage/requirements.csv` (line 283, "partial") and
  `public/industry-coverage/catalogue.json` (the entry at line 5519, its state and assessment text).

## 4. Other files that name T-14 as partial (found with git grep on `bcc4fc12c`)

- `PROFESSIONAL-A-Z-CHECKLIST.md` line 448 (the row) and line 38 (the reconciliation history: "Wave 9: T-14 and T-15 moved from gap to partial", and the wave 95 entry "T-14 updated ... stays partial"): history, leave it, add the new wave's sentence.
- `public/industry-coverage/requirements.csv` line 283 and `public/industry-coverage/catalogue.json` line 5519: generated, see 3.
- `codex-work/TOPIC-1-drawing-and-takeoff-editing.md` line 26 lists T-14 as `gap` (an old brief table; history).
- `proof/audit/IW-DWG/catalogue-ui-requirements.csv` and `proof/audit/IW-DWG/downloads/requirements.csv` line 281: old audit snapshots ("not-assessed"); history.
- `coordination-snapshot-2026-10-31/...`: a snapshot; history.
- `C:\repos\xray-coordination\ROAD-TO-375-2026-11-04.md` questions 53, 76 and 80 (outside the repo).
