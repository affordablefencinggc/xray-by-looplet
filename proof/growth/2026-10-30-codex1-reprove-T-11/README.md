# Fresh re-proof: T-11

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Code: src/studio/TakeoffItemsView.tsx; src/studio/takeoffItems.ts
Re-proof: proof/growth/2026-10-30-codex1-reprove-T-11/browser/t11-stock-lengths-packs.json and browser/t11-stock-lengths-packs.mjs

Result: PASS at 1280x800 and 834x1112. Stock lengths, package quantities, repack and cleared values survive reload.
Hand check: 75 m / 10 m per pack -> 8 packs / 80 m / 5 m surplus. 35 m + 10% waste = 38.5 m; at 6 m lengths, 7 lengths give 42 m. After repacking into 5 m lengths, 8 are needed for 40 m / 1.5 m surplus. Three brackets at 2 per pack require 2 packs / 4 brackets / 1 surplus before clearing.
Captures: runs/desktop-1280x800/ and runs/tablet-834x1112/; downloaded CSVs were read.

Scope: synthetic browser and file fixtures only. This evidence makes no production, native, hardware or external spreadsheet application claim.

The chief owns register pinning.
