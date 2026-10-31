# I-08 re-proof (w-editor): PDF, image and vector export, after D-12 (3) click-to-reference

Run date: 2026-10-31 (local).
Code under test: the working tree of `feature/editor-d12-click-reference` (clone C:/repos/xray-engine-w-editor) at `0f89a618ae31a8657c9a8fb5dc794af40a06afc6` (the D-12 (3) code on the integration tips `b6709958e` (wave 49) and `fb93b3c27` (wave 50)); the runs recorded a clean source tree (`source.changes` empty where the harness records it).
Result: PASS at desktop 1280x800 and tablet 834x1112: green 'I-08 sheet export PASS: 2 viewports, 4 captures' (exit 0) and expected-red 'detected the injected encoder failure at desktop-1280x800, tablet-834x1112' (exit 0).

## Why this re-run

D-12 (3) changed `ArchitectSheets.tsx` (the picking state and the click and key handlers on a view), which this row lists, so the register row's proof expired (proof-expiry on the branch: I-08, D-03, D-07, D-08, D-13 and D-15 expired, 51 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-wave49-reprove-I-08/` (each file compared with cmp: equal): `browser/i08-sheet-export.mjs` (SHA-256 `39759dff9db01333170392be3694bb7f9ef81dc469a2df7e3cc4b3bdcbefa86d`), `verify/read_pdf_clip.py` (SHA-256 `90ff6547873a5ede75ffe350e9e8e0125c185996eb1e20a1691d38f07065105d`), `verify/read_sheet_png.py` (SHA-256 `b9556d62465ccfd587783d40ffabb26bb5d3b582d7c5f092b8179ae63aeda6a5`). Command, against this clone's own vite dev server on port 8127, headless Chromium (the persistent-profile harnesses launch the installed Chrome headless with a profile under the clone's own TEMP, emptied afterwards): `node proof/growth/2026-10-31-d12cr-reprove-I-08/browser/i08-sheet-export.mjs --base=http://127.0.0.1:8127/ (green) and the same with --expect-red (the injected PNG encoder failure)`. Evidence: browser/i08-sheet-export.json, browser/i08-sheet-export-red.json, browser/i08-green.out.txt, browser/i08-red.out.txt.

## Comparison with the last run

proof/growth/2026-10-31-wave49-reprove-I-08/browser/i08-sheet-export.json and i08-sheet-export-red.json: the PDF font subset tags are random six-letter prefixes (RGKQNY+LiberationSans against IMRJET+LiberationSans) and are the only differences; with the tags taken out both files show no difference. The readers report the same: the sheet PNGs, 281,566 dark pixels inside the frame and none in the side bands of the clipped PDF. Captures: 8 captures: 6 byte for byte equal to the chief's wave 49 re-run captures, 2 differ (01-live-sheet-before-export.png at both sizes, 29,156 and 51,192 pixels). I opened tablet 01-live-sheet-before-export.png: the live sheet A-101 with the new 'Reference a view' panel above it and the Export vector PDF and Export sheet PNG buttons, as the check describes. The desktop one was not opened. Both earlier runs were made before this change and before wave 50: this tree adds the 'Reference a view' panel to the sheets page (visible in D-03 tablet 01-before.png and I-08 tablet 01-live-sheet-before-export.png, between Callouts on this sheet and Archived drawing sheets) and the closed 'Notes' row of wave 50 to the inspector column, so the pages are laid out differently and scrolled to different places.

## Proposed register wording

I-08 remains verified on code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Its behaviour is unchanged; D-12 (3) adds a Reference a view panel and a click on a view on the paper, which this row does not cover.

Pin: Code commit `0f89a618ae31a8657c9a8fb5dc794af40a06afc6`. Code: `src/studio/architect/sheetImageExport.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/sheets.ts`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-10-31-d12cr-reprove-I-08/README.md`. New behaviour: `proof/growth/2026-10-31-d12-click-reference/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
