# E-03 re-proof, 2026-10-29 (w-reprove)

Row: **E-03 Named price books and revisions**

Why: Expired (its code list includes scripts/src-test-files.json, which changed after 8f89bede).

Result: **PASS.**

## What was run

- Code commit `b8bb1d4e` (the chief's merge/wave-1029c tip, integration b38cd18c plus wave 3). Clone
  `C:\repos\xray-engine-w-reprove`, branch `feature/reprove-unpinned` at 0fab19ec, a merge of b8bb1d4e whose src,
  scripts and planning trees are identical to b8bb1d4e (`git diff --quiet b8bb1d4e HEAD -- src scripts planning`).
  No product code changed. Own vite dev server on 127.0.0.1:8137; installed Chrome, headless, fresh profile per run;
  desktop 1280x800 and tablet 834x1112; real pointer and keyboard input.
- Harness: `browser/e03-chrome-audit.mjs`, a copy of the Chrome checker's harness (proof/growth/2026-10-28-chrome-audit-E-03/browser), unchanged; fixtures from proof/growth/2026-10-21-e03-price-book-revisions/fixtures.
- Command: `node proof/growth/2026-10-29-reprove-E-03/browser/e03-chrome-audit.mjs http://127.0.0.1:8137/`
  exit 0; log ends "E-03 PASS: an old estimate reproduced against its original price book revision after a newer revision and a reload"; errors 0.

## Results and hand checks

Both sizes: two revisions of the synthetic supplier book imported through the file chooser; the applied line keeps revision 1: 3 ea x 18.50 = AUD 55.50, with "Newer pricing is available. This applied line retains its original rate."; issued Q-E03-R1 frozen on revision 1: subtotal 55.50, tax 10% 5.55, total 61.05 (55.50 x 1.10); the same after a reload.

## Captures

6 captures; opened desktop 02-worksheet-line and tablet 03-issued-quote (seal verified, rate 18.50).

## Proposed register text (append to the E-03 row)

Code commit `b8bb1d4e`. Code: `src/studio/pricing/priceBooks.ts`; `src/studio/pricing/quotePdf.ts`; `src/studio/pricing/priceBookRevision.test.ts`; `src/studio/pricing/PriceBookPanel.tsx`; `scripts/src-test-files.json`. Re-proof: `proof/growth/2026-10-29-reprove-E-03/README.md`.

## Limits

As in the row. Headless Chrome. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
