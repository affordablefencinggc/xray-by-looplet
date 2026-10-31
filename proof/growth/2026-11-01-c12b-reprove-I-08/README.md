# I-08 re-proof (w-editor): PDF, image and vector export, after C-12 (b) notes in issued drawings and paper height

Run date: 2026-11-01 (local).
Code under test: the working tree of `feature/editor-c12-issued-notes` (clone C:/repos/xray-engine-w-editor) at `0f0ccb81bc9e447b49e3b270e353e5f89d47b087` (C-12 (b) on the integration tip `c59305eb5`, wave 51); the source tree was clean while the harnesses ran.
Result: PASS at desktop 1280x800 and tablet 834x1112: I-08 sheet export PASS: 2 viewports, 4 captures; I-08 sheet PNG expected-red detected the injected encoder failure at desktop-1280x800, tablet-834x1112.

## Why this re-run

C-12 (b) changed sheets.ts, which this row lists, so the register row's proof expired (proof-expiry on the branch: C-05, C-06, C-10, I-08, D-08, D-13 and D-15 expired, 50 of 57 ticked rows current).

## Harness and evidence

Copied unchanged from `proof/growth/2026-10-31-d12cr-reprove-I-08/` (each file compared with cmp: equal): `browser/i08-sheet-export.mjs` (SHA-256 `39759dff9db01333170392be3694bb7f9ef81dc469a2df7e3cc4b3bdcbefa86d`), `verify/read_pdf_clip.py` (SHA-256 `90ff6547873a5ede75ffe350e9e8e0125c185996eb1e20a1691d38f07065105d`), `verify/read_sheet_png.py` (SHA-256 `b9556d62465ccfd587783d40ffabb26bb5d3b582d7c5f092b8179ae63aeda6a5`). Command, against this clone's own vite dev server on port 8127, headless Chromium: `node proof/growth/2026-11-01-c12b-reprove-I-08/browser/i08-sheet-export.mjs --base=http://127.0.0.1:8127/ (green) and the same with --expect-red (the injected PNG encoder failure)`. Console output in `browser/i08-green.out.txt`, `browser/i08-red.out.txt`; evidence JSON browser/i08-sheet-export.json and browser/i08-sheet-export-red.json.

## Comparison with the last run

Evidence compared with the earlier package's with the random PDF font tags and floating point noise below 1e-9 taken out (node_modules/.cache/normalised-compare.mjs): no difference. Captures: 8 captures: 8 byte for byte equal to the earlier run's, 0 differ (compared by SHA-256). I opened none of them for this re-run: the checks read the page and the files, and a capture that differs from the earlier run was not examined (the earlier package's README says which of its own captures were opened).

## Proposed register wording

I-08 remains verified on code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Its behaviour is unchanged; C-12 (b) adds notes to issued drawings and the paper height of a note on sheets, PDF and DXF, which this row does not cover.

Pin: Code commit `0f0ccb81bc9e447b49e3b270e353e5f89d47b087`. Code: `src/studio/architect/sheetImageExport.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/sheets.ts`; `src/studio/architect/sheetExport.test.ts`. Re-proof: `proof/growth/2026-11-01-c12b-reprove-I-08/README.md`. New behaviour: `proof/growth/2026-11-01-c12b-issued-notes/README.md`.

Limit: this is a headless development-browser proof on synthetic geometry. It makes no production, native, or hardware claim. Jev review is pending and nothing here claims approval.
