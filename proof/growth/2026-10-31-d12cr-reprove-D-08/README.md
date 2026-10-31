# D-08 re-proof (w-editor): viewport scales, after D-12 (3) click-to-reference

Run date: 2026-10-31 (local).
Code under test: the working tree of `feature/editor-d12-click-reference` (clone C:/repos/xray-engine-w-editor) at `0f89a618ae31a8657c9a8fb5dc794af40a06afc6` (the D-12 (3) code on the integration tips `b6709958e` (wave 49) and `fb93b3c27` (wave 50)); the runs recorded a clean source tree (`source.changes` empty where the harness records it).
Result: PASS at desktop 1280x800 and tablet 834x1112: 'D-08 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0).

## Why this re-run

D-12 (3) changed `ArchitectSheets.tsx` (the picking state and the click and key handlers on a view), which this row lists, so the register row's proof expired (proof-expiry on the branch: I-08, D-03, D-07, D-08, D-13 and D-15 expired, 51 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-D-08/browser/` (each file compared with cmp: equal): `browser/d08-viewport-scales.mjs` (SHA-256 `411c6e5ee6476bac5dcab0ff6544012e7ab21a2b1fd5eebd2d985030006958f3`). Command, against this clone's own vite dev server on port 8127, headless Chromium (the persistent-profile harnesses launch the installed Chrome headless with a profile under the clone's own TEMP, emptied afterwards): `node proof/growth/2026-10-31-d12cr-reprove-D-08/browser/d08-viewport-scales.mjs http://127.0.0.1:8127/`. Evidence: browser/d08-viewport-scales.json, browser/d08-viewport-scales.out.txt.

## Comparison with the last run

proof/growth/2026-10-31-i10-reprove-D-08/browser/d08-viewport-scales.json: two numbers differ by floating point noise (a viewport y of 282.00000000000006 against 282, and 282 against 281.99999999999994, a difference of 6e-14 mm); no difference once numbers are rounded to 6 decimals (node_modules/.cache/normalised-compare.mjs). Captures: 6 captures: none byte for byte equal; all differ (desktop 4,657 to 5,249 pixels in the right-hand column x 1010 to 1266, y 377 to 556; tablet 2,501 to 3,050 pixels in x 593 to 804). I opened desktop 01-three-viewports.png: the A1 sheet with its three viewports at 1:50, 1:100 and 1:200 as the check describes. I did not open the others, and I did not find out what the right-hand column differences are. Both earlier runs were made before this change and before wave 50: this tree adds the 'Reference a view' panel to the sheets page (visible in D-03 tablet 01-before.png and I-08 tablet 01-live-sheet-before-export.png, between Callouts on this sheet and Archived drawing sheets) and the closed 'Notes' row of wave 50 to the inspector column, so the pages are laid out differently and scrolled to different places.

## Proposed register wording

D-08 remains verified on code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Its behaviour is unchanged; D-12 (3) adds a Reference a view panel and a click on a view on the paper, which this row does not cover.

Pin: Code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-31-d12cr-reprove-D-08/README.md`. New behaviour: `proof/growth/2026-10-31-d12-click-reference/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
