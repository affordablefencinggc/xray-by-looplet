# I-08 sheet image and PDF export proof

Code H0: 464bf858e52fdfedf0e5186e21eed8576167050f.
Tested tree: 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629 (wave 37 merge).
Source: sheetImageExport.ts, ArchitectSheets.tsx, issuedDrawingPdf.ts.
Focused suites: sheetExport.test.ts and ArchitectSheets.scope.test.ts.

## Browser proof

Headless Chromium, real mouse and keyboard input, port 8136.
Green run: browser/i08-sheet-export.json, PASS; 5 checks at each
viewport (1280x800 and 834x1112), zero browser errors, 4 captures.
Expected-red run: browser/i08-sheet-export-red.json, PASS expected-red;
injected PNG encoding failure displays an error and downloads no file at
both viewports, zero unexpected browser errors, 2 captures.
All six current captures were opened and read. The exported live and
superseded PNGs were opened and checked separately.

## Independent reads and hand checks

Pillow 12.3.0 reads each sheet PNG as 2381 x 1684 pixels with 5669
pixels per metre (143.99 dpi), approximately 420 x 297 mm. The superseded
PNG contains visibly pale-red watermark pixels. The pixel reader reports
4,004,842 nontransparent pixels and zero fully transparent pixels for each export;
alpha ranges from 219 to 255.
PyMuPDF 1.28.2 and pikepdf 10.10.0 read the downloaded vector PDFs:
Liberation Sans is embedded; the A3 page is 420 x 297 mm. For the wide
plan, the outside left and right page bands contain zero dark pixels while
the clipped drawing frame contains 281,566. The superseded PDF carries
alpha /ca=0.16 and readable SUPERSEDED text. The current run's green,
red, PDF and PNG evidence is in browser/ and runs/.

## Gates

Focused tests: 51 passed, 0 failed.
Full source tests: 5,775 passed, 1 skipped, 0 failed (5,776 total).
TypeScript: npx tsc --noEmit exit 0.
Build: npm run build exit 0.
Planning: 70 passed, 0 failed.
Logs are in tests/.

## Limits and register proposal

The multi-view device frame showed a read-only session lock; it adds no
device-action proof. The separate tablet browser proof passed. This is
headless browser evidence only; it is not a production, print-device,
native, hardware or professional sign-off claim. Jev review remains
pending.

Proposed register wording and state: I-08 partial -> verified. An
authored sheet exports as a vector PDF with embedded Liberation Sans,
viewport clipping at the paper frame, and 16 percent superseded watermark
opacity; sheet PNG exports are A3 landscape at about 144 dpi. Independent
PDF and pixel readers checked both formats at desktop and tablet sizes.
The expected-red run confirms PNG encoding errors are shown and no
download is produced. Scope is the web sheet exporter.
