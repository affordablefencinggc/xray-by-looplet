# D-13 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

The managed order is A-101, S-003, S-002. Reviewing the selected A-101 and S-002 lists that order; changing the design makes the review stale and disables PDF export. The issued record survives reload. Earlier Rev A displays SUPERSEDED and the PDF footer identifies Rev B/date; Rev B shows its typed checker and declared limitations. All 6/6 checks pass per viewport. Checker text is user supplied, not professional approval.

All 18 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/issueSet.ts`; `src/studio/architect/issuedDrawingPdf.ts`; `src/studio/architect/issueHistory.ts`; `src/studio/architect/ArchitectSheets.tsx`. Re-proof: proof/growth/2026-10-31-wave43-reprove-D-13/README.md.
