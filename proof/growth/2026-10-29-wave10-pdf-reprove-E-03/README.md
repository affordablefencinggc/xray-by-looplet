# E-03 re-proof on integration after wave 10, with the issued quote PDF read back (2026-10-29, w-plan)

Row: **E-03 Named price books and revisions**

Why: the wave 10 re-proof (`proof/growth/2026-10-29-wave10-reprove-E-03`) passed, but its harness never downloads a quote PDF, so `quoteDraftPdf` in `src/studio/pricing/quotePdf.ts`, which draws through the embedded font kit since `795f5b24`, did not run in the browser; only `priceBookRevision.test.ts` read the PDF. The chief asked for a browser step that downloads the issued quote PDF and reads it back. This package adds it and runs on integration.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `07a71cc8` (integration `codex/automatic-live-plan-trace-20261017` after wave 10; the E-03 code files are unchanged from `ea5de14b`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10-pdf` from 07a71cc8; it adds only this package and the D-13 one. Nothing installed (pdfjs-dist, pdf-lib and @napi-rs/canvas are already in node_modules). No product code changed; the evidence records the source changes empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input.
- Harness: `browser/e03-chrome-audit.mjs`. Commit `4307fea8` copies it unchanged from proof/growth/2026-10-29-wave10-reprove-E-03/browser; commit `2253056d` adds step 8 and touches nothing else (steps 1 to 7 and their assertions are unchanged, and so is the count of six browser captures).
- Step 8, after the reload and the captures: click Download issued quote PDF on the issued quote; the app says "Issued quote Q-E03-R1 saved as a PDF. Nothing was sent to the customer."; the PDF is read with pdf.js (each page's text items joined with a space, as `priceBookRevision.test.ts` does) and its font resources with pdf-lib, and page 1 is drawn to a PNG with pdf.js and @napi-rs/canvas.
- Command: `node proof/growth/2026-10-29-wave10-pdf-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8139/ 07a71cc8d`; exit 0; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json` (`runs[].issuedQuotePdf`).
- The step was tried once on this same tree before it was committed (it passed at both sizes); those outputs were deleted and the recorded run above uses the committed harness.

## Results and hand checks

Steps 1 to 7, both sizes: identical to the wave 10 evidence apart from random ids and times (3 x 18.50 = 55.50, tax 10% 5.55, total 61.05; the line keeps revision 1 after revision 2 and a reload).

Step 8, both sizes: `Q-E03-R1-issued-quote.pdf`, 1 page, 595 x 842 pt (A4). Its text holds ISSUED QUOTE, Q-E03-R1, the line "Synthetic treated pine post 100x100x2400mm (QA-POST) 3 ea 18.50 AUD 55.50", Subtotal AUD 55.50, Tax 10% AUD +5.55, Total AUD 61.05, and "QA supplier rates revision 1"; 24.00 (the revision 2 rate) is not in it. Fonts: one embedded LiberationSans subset and one LiberationSans-Bold subset (six-letter tag, then the name), no Helvetica, so the font file loaded in the browser and the fallback was not used.

## Captures

Per run in `runs/`: the three browser captures (as in wave 10), the downloaded PDF and its page 1 drawn to a PNG. Opened: tablet 04-issued-quote-pdf-page-1 (the issued quote as printed: 3 ea, 18.50, AUD 55.50, tax AUD +5.55, total AUD 61.05, "QA supplier rates revision 1", the middle dots and the ellipsis in the basis line drawn as themselves). The desktop page was opened in the trial run and is the same layout. Seen while reading it: the rule above the Total line touches the top of the bold "Total" and "AUD 61.05"; not checked against the earlier Helvetica output, and not part of this row.

## Proposed register text (append to the row)

Code commit `07a71cc8`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave10-pdf-reprove-E-03/README.md`.

## Limits

As in the row. The PDF is read by pdf.js and pdf-lib and drawn by pdf.js, not printed or opened in a desktop viewer. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
