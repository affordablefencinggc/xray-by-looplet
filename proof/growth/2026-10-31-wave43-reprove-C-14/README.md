# C-14 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

The synthetic line appears after drawing, survives reload, disappears on Undo and returns on Redo at both sizes. The UI labels switch between Undo: add line and Redo: add line. The unchanged harness checks stored records and history. It does not provide a numbered checks array; no assertion count is invented.

All 8 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/history.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/history.test.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-C-14/README.md.
