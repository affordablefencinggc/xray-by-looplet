# D-07 re-proof (w-editor): title blocks, after D-12 (3) click-to-reference

Run date: 2026-10-31 (local).
Code under test: the working tree of `feature/editor-d12-click-reference` (clone C:/repos/xray-engine-w-editor) at `0f89a618ae31a8657c9a8fb5dc794af40a06afc6` (the D-12 (3) code on the integration tips `b6709958e` (wave 49) and `fb93b3c27` (wave 50)); the runs recorded a clean source tree (`source.changes` empty where the harness records it).
Result: PASS at desktop 1280x800 and tablet 834x1112: 'D-07 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0).

## Why this re-run

D-12 (3) changed `ArchitectSheets.tsx` (the picking state and the click and key handlers on a view), which this row lists, so the register row's proof expired (proof-expiry on the branch: I-08, D-03, D-07, D-08, D-13 and D-15 expired, 51 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-D-07/browser/` (each file compared with cmp: equal): `browser/d07-title-blocks.mjs` (SHA-256 `480d6bad0a527ff8899aab7b0bdf6b012d77ccdfd71dc63330b3f9ee2f811bb5`). Command, against this clone's own vite dev server on port 8127, headless Chromium (the persistent-profile harnesses launch the installed Chrome headless with a profile under the clone's own TEMP, emptied afterwards): `node proof/growth/2026-10-31-d12cr-reprove-D-07/browser/d07-title-blocks.mjs http://127.0.0.1:8127/`. Evidence: browser/d07-title-blocks.json, browser/d07-title-blocks.out.txt.

## Comparison with the last run

proof/growth/2026-10-31-i10-reprove-D-07/browser/d07-title-blocks.json: no difference. Captures: 10 captures: none byte for byte equal to codex-1's I-10 re-proof captures; all 10 differ (desktop 849 to 4,657 pixels, mostly in the right-hand column x 999 to 1266; tablet 2,502 to 63,523). I opened tablet 03-long-values-a1.png: the A1 sheet with the long title block and the External CAD references card of wave 49 under the CAD exchange row, laid out as the check describes. I did not open the other nine, and I did not find out what the right-hand column differences at desktop are. Both earlier runs were made before this change and before wave 50: this tree adds the 'Reference a view' panel to the sheets page (visible in D-03 tablet 01-before.png and I-08 tablet 01-live-sheet-before-export.png, between Callouts on this sheet and Archived drawing sheets) and the closed 'Notes' row of wave 50 to the inspector column, so the pages are laid out differently and scrolled to different places.

## Proposed register wording

D-07 remains verified on code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Its behaviour is unchanged; D-12 (3) adds a Reference a view panel and a click on a view on the paper, which this row does not cover.

Pin: Code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Code: `src/studio/architect/titleBlock.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/ArchitectInspector.tsx`; `src/studio/architect/titleBlock.test.ts`. Re-proof: `proof/growth/2026-10-31-d12cr-reprove-D-07/README.md`. New behaviour: `proof/growth/2026-10-31-d12-click-reference/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
