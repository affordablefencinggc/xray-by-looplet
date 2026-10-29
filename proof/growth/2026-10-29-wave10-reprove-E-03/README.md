# E-03 re-proof on wave 10 (2026-10-29, w-plan)

Row: **E-03 Named price books and revisions**

Why: the wave 10 tree changes files this row lists since its last pin `d0a5cdab`: src/studio/pricing/quotePdf.ts (the quote PDF is drawn through the shared font kit, `src/studio/architect/pdfFonts.ts`, with an embedded font instead of the standard Helvetica, `795f5b24`) and scripts/src-test-files.json (three suites added).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `ea5de14b` (the chief's merge/wave-1029l tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave10`, a `--no-ff` merge of integration 0c23bdb0 and ea5de14b whose tree is identical to ea5de14b outside the wave 10 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records the source changes empty. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave9-reprove-E-03/browser.
- Command: `node proof/growth/2026-10-29-wave10-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8139/ ea5de14b6`; exit 0, first attempt; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.
- Unit tests: `unit-tests.log`, `node --experimental-strip-types --test` on priceBookRevision, quotePdf and quoteSeal tests: 24 of 24 pass.

## What reaches the changed file

The browser harness issues the quote but does not download a quote PDF, so it does not run `quoteDraftPdf`, the function that changed. The issued quote PDF is read in `src/studio/pricing/priceBookRevision.test.ts` (in `unit-tests.log`): `quoteDraftPdf` on the restored issued quote, drawn with the embedded font, reads back "ISSUED QUOTE", Q-E03-R1, 18.50, AUD 55.50, AUD 61.05 and "revision 1", and not the newer 24.00. quotePdf and quoteSeal tests (the unsealed-quote golden text among them) pass in the same run.

## Results and hand checks

Both sizes, metric: an estimate issued on price book revision 1 (3 x 18.50 = 55.50, tax 10% 5.55, total 61.05) reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 and says newer pricing is available; the stored issued quote has rate 18.50, amount 55.50, total 61.05 and pricing basis revision 1 with the revision 1 fixture's SHA-256; the seal verifies; 0 browser errors.

Against the previous evidence (`proof/growth/2026-10-29-wave9-reprove-E-03`) the only differences are random ids (project, price book, issue) and times.

## Captures

6 captures in `runs/`; opened: desktop 03-issued-quote (Approved estimate R1: subtotal 55.50, tax 10% 5.55, total 61.05, "Seal verified") and tablet 02-worksheet-line (3 ea x 18.50 = AUD 55.50, QA supplier rates revision 1 source line 2, "Newer pricing is available. This applied line retains its original rate.").

## Proposed register text (append to the row)

Code commit `ea5de14b`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave10-reprove-E-03/README.md`.

## Limits

As in the row. The quote PDF itself is proved by the unit test, not in the browser run. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
