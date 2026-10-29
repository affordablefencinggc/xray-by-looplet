# E-03 re-proof on wave 12 (2026-10-29, chief)

Row: **E-03 Named price books and revisions**

Why: wave 12 changes files this row lists since its last re-proof at `36ca2052`: src/studio/pricing/priceBooks.ts and src/studio/pricing/PriceBookPanel.tsx (w-quality E-15 percentage preliminaries and the quote review total, `93ae1877b`, `6007838b1`, `9259873e1`) and src/studio/pricing/quotePdf.ts (w-editor's rule over the totals, `16c20378a`, merged with E-15's item rows at `8e7b592a1`).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, first attempt.

## What was run

- Code commit `05937e5d` (the chief's merge/wave-1029n code tip; later commits on that branch are proof and register only). Clone `C:\repos\xray-engine-b0`, the chief's own vite dev server on 127.0.0.1:8140. Nothing installed.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from `proof/growth/2026-10-29-wave11-reprove-E-03/browser` (with the step that downloads the issued quote PDF and reads it back).
- Command: `node proof/growth/2026-10-29-wave12-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8140/ 05937e5d9`; exit 0; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.

## Results and hand checks

Both sizes: an estimate issued on price book revision 1 reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 (rate 18.50). The issued quote PDF (1 page) reads ISSUED QUOTE, Q-E03-R1, 3 ea x 18.50 = AUD 55.50, tax 10% AUD +5.55, total AUD 61.05; 55.50 x 0.10 = 5.55 and 55.50 + 5.55 = 61.05. Fonts embedded: Liberation Sans subset (regular and bold).

## Captures

Per size in `runs/`: 3 browser captures, the issued quote PDF and its page 1 drawn to a PNG. Opened: tablet `04-issued-quote-pdf-page-1.png` (the figures above; the rule over Total is clear of the capitals under it and of the tax line above).

## Proposed register text (append to the row)

Code commit `05937e5d`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave12-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
