# E-03 re-proof on wave 9 (2026-10-29, w-plan)

Row: **E-03 Named price books and revisions**

Why: the wave 9 tree changes files this row lists since its last pin `e73ecfd8`: scripts/src-test-files.json.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, in metric (the default), 0 browser errors.

## What was run

- Code commit `d0a5cdab` (the chief's merge/wave-1029k tip: 070ec68b plus d0a5cdab, which only drops a suite that does not exist yet from `scripts/src-test-files.json`). Clone `C:\repos\xray-engine-w-plan`, branch `feature/reprove-wave9`, a merge of integration c3f7cbc1 and d0a5cdab whose tree is identical to d0a5cdab outside the wave 9 proof packages. Nothing installed (`@pdf-lib/fontkit` is already in `package.json`). No product code changed; the evidence records `srcChanges` empty. Own vite dev server on 127.0.0.1:8139, warmed with two page loads before the first harness; installed Chrome, headless, fresh profile per run; real pointer and keyboard input.
- Harness: `browser/e03-chrome-audit.mjs`, copied unchanged from proof/growth/2026-10-29-wave8-reprove-E-03/browser.
- Command: `node proof/growth/2026-10-29-wave9-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8139/ d0a5cdabb`; exit 0; log `browser/e03-chrome-audit.log`; evidence `browser/e03-price-book-revisions.json`.
- Undo: this harness uses no undo, so T-14 (each takeoff assignment is now its own undo step) does not touch it.

## Results and hand checks

Both sizes, metric: an estimate issued on price book revision 1 (3 x 18.50 = 55.50, tax 10% 5.55, total 61.05) reproduces after revision 2 is imported and after a reload; the worksheet line keeps revision 1 and says newer pricing is available; the seal verifies; 0 browser errors.

Against the previous evidence the only differences are the random issue ids. Previous evidence: `proof/growth/2026-10-29-wave8-reprove-E-03`.

## Captures

6 captures in `runs/`; opened: desktop 03-issued-quote (R1: subtotal 55.50, tax 5.55, total 61.05, seal verified) and tablet 02-worksheet-line (3 ea x 18.50 = 55.50, revision 1, "Newer pricing is available").

## Proposed register text (append to the row)

Code commit `d0a5cdab`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-wave9-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
