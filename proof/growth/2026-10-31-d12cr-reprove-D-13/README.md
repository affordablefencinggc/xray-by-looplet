# D-13 re-proof (w-editor): issue sets, after D-12 (3) click-to-reference

Run date: 2026-10-31 (local).
Code under test: the working tree of `feature/editor-d12-click-reference` (clone C:/repos/xray-engine-w-editor) at `0f89a618ae31a8657c9a8fb5dc794af40a06afc6` (the D-12 (3) code on the integration tips `b6709958e` (wave 49) and `fb93b3c27` (wave 50)); the runs recorded a clean source tree (`source.changes` empty where the harness records it).
Result: PASS at desktop 1280x800 and tablet 834x1112: 'D-13 acceptance passed at desktop-1280x800 and tablet-834x1112.' (exit 0).

## Why this re-run

D-12 (3) changed `ArchitectSheets.tsx` (the picking state and the click and key handlers on a view), which this row lists, so the register row's proof expired (proof-expiry on the branch: I-08, D-03, D-07, D-08, D-13 and D-15 expired, 51 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-i10-reprove-D-13/browser/` (each file compared with cmp: equal): `browser/d13-issue-sets.mjs` (SHA-256 `9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441`). Command, against this clone's own vite dev server on port 8127, headless Chromium (the persistent-profile harnesses launch the installed Chrome headless with a profile under the clone's own TEMP, emptied afterwards): `node proof/growth/2026-10-31-d12cr-reprove-D-13/browser/d13-issue-sets.mjs http://127.0.0.1:8127/`. Evidence: browser/d13-issue-sets.json, browser/d13-issue-sets.out.txt.

## Comparison with the last run

proof/growth/2026-10-31-i10-reprove-D-13/browser/d13-issue-sets.json: the PDF font subset tags are random six-letter prefixes that differ on every run (RBCTNU+LiberationSans-Bold against SSCDLB+LiberationSans-Bold); with the tags taken out the only difference left is the order of two font names in one list (LiberationSans and LiberationSans-Bold, the same two fonts). Captures: 18 captures: 8 byte for byte equal to codex-1's I-10 re-proof captures, 10 differ (15,078 to 50,633 pixels each, spread over the page). I opened tablet 03-stale-review.png: the issue review dialog with 'The design changed after this review. Review the issue again before exporting.' and the Export issue PDF button disabled, as the check describes. The other nine were not opened. Both earlier runs were made before this change and before wave 50: this tree adds the 'Reference a view' panel to the sheets page (visible in D-03 tablet 01-before.png and I-08 tablet 01-live-sheet-before-export.png, between Callouts on this sheet and Archived drawing sheets) and the closed 'Notes' row of wave 50 to the inspector column, so the pages are laid out differently and scrolled to different places.

## Proposed register wording

D-13 remains verified on code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Its behaviour is unchanged; D-12 (3) adds a Reference a view panel and a click on a view on the paper, which this row does not cover.

Pin: Code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: `proof/growth/2026-10-31-d12cr-reprove-D-13/README.md`. New behaviour: `proof/growth/2026-10-31-d12-click-reference/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
