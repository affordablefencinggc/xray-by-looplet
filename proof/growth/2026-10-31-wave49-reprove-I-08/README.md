# I-08 chief re-run after the I-10 merge (wave 49), 2026-10-31

Row: I-08 PDF, image and vector export. Run by the chief (xray-engine-ad) on the merged tree 66b9a31b96fa2df17b72cc70f6bc26f83c4bfdbc (integration dfcd89015 plus codex-1's I-10 at 0d3a42c90, C:/repos/xray-engine-b0, branch merge/wave-1031m). I-10 changed ArchitectSheets.tsx, which this row lists, so the wave 48 pin expired. Jev review is pending; nothing here claims approval.

## What I ran

- Harness `browser/i08-sheet-export.mjs` and the readers in `verify/` copied byte for byte from proof/growth/2026-10-31-wave43-reprove-I-08 (cmp printed identical for the harness).
- Server: a FRESH dev server on port 8140 started for this run only; the port was free before (a pre-check got no answer) and the server log has no "already in use" line (C:/tmp/w49/dev8140.log).
- Green: PASS at desktop 1280x800 and tablet 834x1112, browserErrors 0 (`browser/i08-sheet-export.json`, `browser/i08-green.out.txt`). Expected-red: PASS, the injected PNG encoder failure is shown and nothing is downloaded at both sizes (`browser/i08-sheet-export-red.json`, `browser/i08-red.out.txt`).
- The harness readers report: sheet PNGs 2381 x 1684 pixels; the clipped wide-plan PDF has 0 dark pixels in the left and right page bands and 281,566 inside the frame, at both sizes.

## What I read myself

- Capture opened: runs/desktop-1280x800/02-superseded-sheet-preview.png (the paper preview of A-101 with the pale-red SUPERSEDED watermark across the Studio and Workshop plan, A3 title block, scale bar 0 to 5 m at 1:50).
- My own PyMuPDF and pikepdf read of the exported PDFs in runs/tablet-834x1112/files: superseded-sheet.pdf is one A3 landscape page (1190.55 x 841.89 pt) with opacity 0.16, 32 fonts all embedded, and SUPERSEDED in its text; wide-live-sheet.pdf is A3 with no alpha state and 28 fonts all embedded.

## What I relied on

codex-1's earlier deliberate-break evidence for the exporter (proof/growth/2026-10-30-exchange-i08-sheet-exports/README.md) and my wave 43 re-run (proof/growth/2026-10-31-wave43-reprove-I-08/README.md). Gates for the merged tree are mine: C:/tmp/w49/rc.txt (tsc 0, src 0, build 0).

## Limits

As in the wave 43 README: web sheet exporter only; PDF read by MuPDF and pikepdf, not Acrobat, Preview, Edge, Firefox or a phone reader; no SVG export; no paper print; one synthetic design in headless Chromium at two sizes. I opened one capture and one set of exported PDFs this time, not all six captures.

Pin: Code commit `66b9a31b96fa2df17b72cc70f6bc26f83c4bfdbc`. Code: `src/studio/architect/sheetImageExport.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/sheets.ts`; `src/studio/architect/sheetExport.test.ts`. Re-proof: proof/growth/2026-10-31-wave49-reprove-I-08/README.md.
