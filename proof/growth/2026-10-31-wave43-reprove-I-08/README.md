# I-08 chief re-run on the merged tree (wave 43), 2026-10-31

Row: I-08 PDF, image and vector export (clipping, scale, fonts and transparency). Run by the chief (xray-engine-ad) on the merged integration tree 8584a22a5 (C:\repos\xray-engine-b0, branch merge/wave-1031f), against the dev server on port 8140. Jev review is pending; nothing here claims approval.

## What I ran

- The harness `browser/i08-sheet-export.mjs` (and `i08-multiview-audit.mjs`, not run) and the readers `verify/read_pdf_clip.py` and `verify/read_sheet_png.py` were copied byte for byte from proof/growth/2026-10-30-exchange-i08-sheet-exports (cmp reported identical for the harness).
- Green run: `node browser/i08-sheet-export.mjs --base=http://127.0.0.1:8140/` printed `I-08 sheet export PASS: 2 viewports, 4 captures`; the evidence JSON `browser/i08-sheet-export.json` has result PASS and browserErrors empty. Output: `browser/i08-green.out.txt`.
- Expected-red run: the same harness with `--expect-red` printed `I-08 sheet PNG expected-red detected the injected encoder failure at desktop-1280x800, tablet-834x1112` (the harness injects a PNG encoding failure, so the page must show an error and download nothing). Output: `browser/i08-red.out.txt`, evidence `browser/i08-sheet-export-red.json`, captures in `runs-red/`.
- Viewports: desktop 1280x800 and tablet 834x1112, headless Chromium, real pointer and keyboard events, synthetic demonstration design (Courtyard studio) only.

## Stale-server correction (same day)

My first run (the one whose numbers appear below) was started while an older dev server of mine from 2026-10-29 was still listening on port 8140; the fresh server I launched logged "Port 8140 is already in use" (C:/tmp/w48/dev8140.log), so that run may have been served by a stale module graph. I stopped both (identity checked by command line and port), started a fresh server (C:/tmp/w48/dev8140b.log shows it ready) and ran green and expected-red again: both PASS with the same results (only the random font-subset prefix in the PDF font names differs, QIELQE then OKJYFG). The committed evidence, captures and exported files are from the second, fresh-server run. The captures I opened were from the first run; the second run's captures are the same views of the same design.

## What I read myself

- Captures opened: runs/desktop-1280x800/01-live-sheet-before-export.png, runs/tablet-834x1112/01-live-sheet-before-export.png, runs/tablet-834x1112/02-superseded-sheet-preview.png, and the exported sheet PNG runs/desktop-1280x800/files/superseded-sheet.png. The sheet screens show the A3 and 1:50 controls, Export vector PDF and Export sheet PNG, Plot styles and the PDF-limits disclosure; the exported PNG is an A3 landscape drawing (Studio and Workshop rooms, 9000 x 6000 dimensions, D01 and D02 door swings, W01, scale bar 0 to 5 m at 1:50, title block A-101 REV A) with a pale-red SUPERSEDED watermark across it. I did not open the red-run captures or the multi-view audit.
- Independent PDF read by me (PyMuPDF 1.28.2 and pikepdf 10.10.0, `python -I`): superseded-sheet.pdf is one page, MediaBox 1190.55 x 841.89 pt (A3 landscape), has a graphics state with opacity 0.16, and its text contains SUPERSEDED; wide-live-sheet.pdf is A3, has no alpha states, 28 fonts all embedded (PyMuPDF font list reports every font with an extension, all named QIELQE+LiberationSans); issue-revised.pdf has 2 pages of 595.28 x 841.89 pt.
- The harness's own readers (in `browser/i08-sheet-export.json`, imageReads and pdfReads): each sheet PNG is 2381 x 1684 pixels at 5669 pixels per metre (143.99 dpi), alpha 219 to 255, 0 fully transparent pixels, 4,004,842 opaque pixels; for the wide plan the clipped PDF has 0 dark pixels in the left and right page bands and 281,566 inside the frame.

## What I relied on from codex-1

Its README (proof/growth/2026-10-30-exchange-i08-sheet-exports/README.md) for the code (464bf858e), the unit suites (sheetExport.test.ts, ArchitectSheets.scope.test.ts), the earlier deliberate-break evidence and its 6 current captures; I did not re-run its break tests myself. The gates on the merged tree are mine: tsc 0, `node scripts/run-src-tests.mjs` 0 fail, build 0, planning 34 pass, in C:\tmp\w48\rc.txt and the logs beside it.

## Limits

Only the web sheet exporter was checked: the PDF by MuPDF and pikepdf (not Acrobat, Preview, Edge, Firefox or a phone reader), the PNG by Pillow; no paper print; one synthetic design; headless Chromium at two sizes; the multi-view frame showed a read-only session lock and adds no device-action proof; SVG sheet export does not exist and is not claimed.

Pin: Code commit `8584a22a58c716d453ad0289c4ab5bb96baf7562`. Code: `src/studio/architect/sheetImageExport.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/sheets.ts`; `src/studio/architect/sheetExport.test.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-I-08/README.md.
