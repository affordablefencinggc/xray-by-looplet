# D-15 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

Rev A versus Rev B lists one sheet added and geometry +1/-1/1. The overlay aligns the earlier drawing by X 1500 mm and displays revision clouds. Total wall run changes 38.00 to 42.00 m: 38 + 2 m longer wall + 4 m partition - 2 m screen = 42 m. Comparing working draft exposes the later Wall 2 height edit; reloading returns the same issued-revision comparison. All 6/6 checks pass per viewport. Quantities are authored design values.

All 14 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/revisionDelta.ts`; `src/studio/architect/revisionDeltaIssues.test.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/RevisionOverlay.tsx`; `src/studio/architect/revisionClouding.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-D-15/README.md.
