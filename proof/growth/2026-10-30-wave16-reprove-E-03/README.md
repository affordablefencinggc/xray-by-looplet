# E-03 re-proof on wave 16 (2026-10-30, chief)

Row: **E-03 Named price books and revisions**

Why: wave 16 registered a new test suite (w-editor's D-12 callout spacing), which changes scripts/src-test-files.json, a file this row listed. No pricing file changed. From this re-proof the row no longer lists the test manifest: it decides which test files the gate runs, not what this row's journey does, and each new suite registered anywhere in the app would otherwise expire this row.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors, first attempt.

## What was run

- Code commit `31dd5d08` (the chief's merge/wave-1030c tip: integration 2460ee85 plus D-12 and the manifest line). Clone C:/repos/xray-engine-b0, the chief's own vite dev server on 127.0.0.1:8140. Nothing installed.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from `proof/growth/2026-10-29-wave13a-reprove-E-03/browser`.
- Command: `node proof/growth/2026-10-30-wave16-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8140/ 31dd5d080`; exit 0, first attempt; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.

## Results and hand checks

Both sizes: an estimate issued on price book revision 1 reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 (rate 18.50). The issued quote PDF (1 page) reads ISSUED QUOTE, Q-E03-R1, 3 ea x 18.50 = AUD 55.50, tax 10% AUD +5.55, total AUD 61.05; 55.50 x 0.10 = 5.55 and 55.50 + 5.55 = 61.05. Fonts embedded: Liberation Sans subset (regular and bold).

## Captures

Per size in `runs/`: 3 browser captures, the issued quote PDF and its page 1 drawn to a PNG. Opened: desktop `03-issued-quote.png` (Approved estimate R1: subtotal 55.50, tax 10% +5.55, total 61.05, "Seal verified").

## Proposed register text (append to the row)

Code commit `31dd5d08`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`. Re-proof: `proof/growth/2026-10-30-wave16-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
