# Fresh re-proof: T-06

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Code: src/studio/TakeoffItemsPanel.tsx; src/studio/TakeoffItemsView.tsx; src/studio/takeoffItems.ts
Re-proof: proof/growth/2026-10-30-codex1-reprove-T-06/browser/t06.json and browser/t06-trade-packages-rfc4180.mjs

Result: PASS at 1280x800 and 834x1112 with the RFC4180-aware CSV reader. Item moves, group rename, undo/redo, measurement reassignment and reload preserve 5 m + 4 m = 9 m.
Hand check: Carpentry and plasterboard totals are 5 m and 4 m before the group move; after the move the package total remains 9 m. Undo restores both original assignments; reload keeps the final assignment.
Captures: runs/desktop-1280x800/ and runs/tablet-834x1112/; 18 referenced captures reviewed. The copied unchanged harness failure is documented separately at proof/growth/2026-10-30-codex1-reprove-T-06-unchanged/README.md.

Scope: synthetic browser and file fixtures only. This evidence makes no production, native, hardware or external spreadsheet application claim.

The chief owns register pinning.
