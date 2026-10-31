# C-09 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

The connected synthetic reference lines and fillet arc render at both viewports after reload, with no recovery/error screen. The fixture is loaded as connected geometry, and the unchanged harness compares the saved entities and endpoints. It does not provide a numbered checks array; no assertion count is invented.

All 4 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/precision.ts`; `src/studio/architect/precisionSession.fixture.ts`; `src/studio/architect/architect.test.ts`; `src/studio/architect/persistence.ts`; `src/studio/architect/ArchitectWorkspace.tsx`. Re-proof: proof/growth/2026-10-31-wave43-reprove-C-09/README.md.
