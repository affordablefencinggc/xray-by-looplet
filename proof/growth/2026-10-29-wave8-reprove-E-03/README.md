# E-03 re-proof on wave 8 (2026-10-29, w-plan)

Row: **E-03 Price book revisions**

Why: the wave 8 tree changes files this row lists since its last pin `ac8cb5d5`: scripts/src-test-files.json.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `e73ecfd8` (the chief's merge/wave-1029i tip). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave8`, a merge of integration e36bd114 and e73ecfd8 whose whole tree is identical to e73ecfd8 (`git diff e73ecfd84 HEAD` is empty). `@pdf-lib/fontkit` 1.1.1 installed with `--no-save --ignore-scripts` (Daniel's approval, FINISH-LINE.md). No product code changed. Own vite dev server on 127.0.0.1:8139; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave7-reprove-E-03/browser.
- Command: `node proof/growth/2026-10-29-wave8-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8139/ e73ecfd84`; exit 0; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.

## Results and hand checks

Both sizes, metric: an estimate issued on price book revision 1 (3 x 18.50 = 55.50, tax 10% 5.55, total 61.05) reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 and says newer pricing is available; the seal verifies; 0 errors.

Against the previous evidence the only differences are the random issue ids.

## Captures

6 captures in `runs/`; opened: desktop 03-issued-quote (R1: subtotal 55.50, tax 5.55, total 61.05, seal verified), tablet 02-worksheet-line (3 ea x 18.50 = 55.50, revision 1, "Newer pricing is available").

## Proposed register text (append to the row)

Code commit `e73ecfd8`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave8-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
