# T-07 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

The breakdown initially reports 19 unresolved items and missing density/rate. Declaring Wall 1 values reduces it to 17 unresolved, with Wall 1 at zero unresolved. 21.075 m2 net * 1.05 = 22.12875 m2 order, displayed 22.129; 21.075 * .11 * 1800 = 4172.85 kg, displayed to the app precision. The declared values survive reload. All 3/3 checks pass per viewport.

All 6 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/assemblyBreakdown.ts`; `src/studio/architect/ArchitectWorkspace.tsx`; `src/studio/architect/materialBridge.ts`; `src/studio/architect/geometry.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-T-07/README.md.
