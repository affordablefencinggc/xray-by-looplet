# Fresh re-proof: E-10

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Code: src/studio/pricing/PriceBookPanel.tsx; src/studio/pricing/priceBooks.ts
Re-proof: proof/growth/2026-10-30-codex1-reprove-E-10/browser/e10-adjustments.json and browser/e10-adjustments.mjs

Result: PASS at 1280x800 and 834x1112. Percentage inputs outside the allowed range are refused, accepted adjustments retain their order after reload.
Hand check: AUD 1,000 less 7.5% = 925; plus 5% contingency = 971.25; plus 12% margin = AUD 1,087.80. A 101% input is refused.
Captures: runs/desktop-1280x800/ and runs/tablet-834x1112/.

Scope: synthetic browser and file fixtures only. This evidence makes no production, native, hardware or external spreadsheet application claim.

The chief owns register pinning.
