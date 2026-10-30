# Fresh re-proof: E-01 and E-02

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Code: src/studio/pricing/PriceBookPanel.tsx; src/studio/pricing/priceBooks.test.ts; src/studio/pricing/priceBooks.ts
Re-proof: proof/growth/2026-10-30-codex1-reprove-E-01-E-02/browser/e01-e02-workbook-import.json and browser/e01-e02-workbook-import.mjs

Result: PASS at 1280x800 and 834x1112. The synthetic workbook walk refuses macro-enabled input, prevents mapped formulas from becoming rates, reports row errors, and keeps saved source records after reload.
Hand check: Mapped formula cells, even with cached values, do not become rates. An XLSM is refused before import.
Captures: runs/desktop-1280x800/ and runs/tablet-834x1112/ contain the reviewed captures.

Scope: synthetic browser and file fixtures only. This evidence makes no production, native, hardware or external spreadsheet application claim.

The chief owns register pinning.
