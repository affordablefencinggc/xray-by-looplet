# E-03 re-proof on wave 11 (2026-10-29, w-plan)

Row: **E-03 Named price books and revisions**

Why: the wave 11 tree changes a file this row lists since its last re-proof at `07a71cc8`: src/studio/pricing/priceBooks.ts (E-06 removal history, `53730aae`: the 10 most recent removals kept and undone newest first) and scripts/src-test-files.json (`f24ee708`).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `36ca2052` (the chief's merge/wave-1029m tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave11`, a `--no-ff` merge of integration 07a71cc8 and 36ca2052 whose tree is identical to 36ca2052 outside the wave 11 proof packages. Nothing installed (no dependency list changed). No product code changed; the evidence records no source change. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs` and warmed with two page loads; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted after the run.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave10-pdf-reprove-E-03/browser (with the step that downloads the issued quote PDF and reads it back).
- Command: `node proof/growth/2026-10-29-wave11-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8139/ 36ca20528`; exit 0, first attempt; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.

## Results and hand checks

Both sizes, metric: an estimate issued on price book revision 1 (3 x 18.50 = 55.50, tax 10% 5.55, total 61.05) reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 and says newer pricing is available. Step 8: the issued quote PDF downloaded in the browser (1 page, A4) reads ISSUED QUOTE, Q-E03-R1, 3 ea 18.50 AUD 55.50, tax AUD +5.55, total AUD 61.05 and "QA supplier rates revision 1", without 24.00; it is drawn in embedded LiberationSans and LiberationSans-Bold subsets, no Helvetica.

Against the previous evidence (`proof/growth/2026-10-29-wave10-pdf-reprove-E-03`): the only differences are random ids, times and the font subset tags (named after each quote's random issue id).

## Captures

Per size in `runs/`: 3 browser captures, the issued quote PDF and its page 1 drawn to a PNG; opened: desktop 03-issued-quote (Approved estimate R1: subtotal 55.50, tax 10% +5.55, total 61.05, "Seal verified"), tablet 04-issued-quote-pdf-page-1 (the PDF as printed, the same figures).

## Proposed register text (append to the row)

Code commit `36ca2052`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave11-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
