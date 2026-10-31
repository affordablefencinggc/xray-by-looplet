# D-03 re-proof (w-editor): sheet add and duplicate, after D-12 (3) click-to-reference

Run date: 2026-10-31 (local).
Code under test: the working tree of `feature/editor-d12-click-reference` (clone C:/repos/xray-engine-w-editor) at `0f89a618ae31a8657c9a8fb5dc794af40a06afc6` (the D-12 (3) code on the integration tips `b6709958e` (wave 49) and `fb93b3c27` (wave 50)); the runs recorded a clean source tree (`source.changes` empty where the harness records it).
Result: PASS at desktop 1280x800 and tablet 834x1112: 'D-03 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0).

## Why this re-run

D-12 (3) changed `ArchitectSheets.tsx` (the picking state and the click and key handlers on a view), which this row lists, so the register row's proof expired (proof-expiry on the branch: I-08, D-03, D-07, D-08, D-13 and D-15 expired, 51 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-D-03/browser/` (each file compared with cmp: equal): `browser/d03-add-duplicate.mjs` (SHA-256 `272fd0ba39566311f6bb652cebbb866defff362e6540deeb8df1ce098d154d8a`). Command, against this clone's own vite dev server on port 8127, headless Chromium (the persistent-profile harnesses launch the installed Chrome headless with a profile under the clone's own TEMP, emptied afterwards): `node proof/growth/2026-10-31-d12cr-reprove-D-03/browser/d03-add-duplicate.mjs http://127.0.0.1:8127/`. Evidence: browser/d03-add-duplicate.json, browser/d03-add-duplicate.out.txt.

## Comparison with the last run

proof/growth/2026-10-31-i10-reprove-D-03/browser/d03-add-duplicate.json: no difference. Captures: 10 captures: 5 byte for byte equal to codex-1's I-10 re-proof captures (the desktop ones), 5 differ (all tablet: 47,667 to 49,247 pixels inside x 13 to 820, y 845 to 1066, by the pixel diff). I opened tablet 01-before.png and the I-10 run's: the same state, with the new 'Reference a view' panel (the sheet to make it from, A-101 marked 'this sheet', the label offered Detail 1, Pick a view on the paper) above 'Archived drawing sheets'. The other four tablet captures differ in the same region and were not opened. Both earlier runs were made before this change and before wave 50: this tree adds the 'Reference a view' panel to the sheets page (visible in D-03 tablet 01-before.png and I-08 tablet 01-live-sheet-before-export.png, between Callouts on this sheet and Archived drawing sheets) and the closed 'Notes' row of wave 50 to the inspector column, so the pages are laid out differently and scrolled to different places.

## Proposed register wording

D-03 remains verified on code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Its behaviour is unchanged; D-12 (3) adds a Reference a view panel and a click on a view on the paper, which this row does not cover.

Pin: Code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Code: `src/studio/architect/authoredSheetSet.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/authoredSheetSet.test.ts`. Re-proof: `proof/growth/2026-10-31-d12cr-reprove-D-03/README.md`. New behaviour: `proof/growth/2026-10-31-d12-click-reference/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
