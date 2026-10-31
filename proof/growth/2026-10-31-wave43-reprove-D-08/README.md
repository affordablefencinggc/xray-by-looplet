# D-08 combined merge re-proof

Tested commit: c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Branch: feature/exchange-wave43-reprove. No source edit.

The sheet displays three viewports at 1:50, 1:100 and 1:200. Changing only the first viewport to 1:100 changes its drawing size; the other two stay fixed. The state survives reload. The PDF reader checks the 9000 mm and 6000 mm model runs at each scale (9000/50*72/25.4 = 510.2362 pt, 9000/100*72/25.4 = 255.1181 pt, 9000/200*72/25.4 = 127.5591 pt). All 4/4 checks pass per viewport.

All 6 captures were opened individually. Capture names/hashes and inspection record: browser/capture-inspection.json. Original/copy harness SHA-256: browser/harness-copy-sha256.json. All acceptance harnesses are byte-identical to the chief-specified sources. Result counts are in browser/results-summary.json. Browser run logs and JSON are in browser/; captures and generated fixture exports are in runs/.

Headless local development browser at 1280x800 and 834x1112, real pointer/keyboard events, synthetic fixtures only. No production/native/hardware/engineering-sign-off claim. This immutable-tip re-proof introduces no deliberate source break. Embedded phone/tablet auditing was attempted separately in C-03/C-04 and only captured startup screens; direct tablet acceptance is distinct from embedded-frame coverage. The chief owns register edits and the Jev review status remains pending.

Pin: Code commit c5367ea5d4456832a9cfbb50b964a6646bd7f1fc. Code: `src/studio/architect/sheets.ts`; `src/studio/architect/ArchitectSheets.tsx`; `src/studio/architect/sheetExport.test.ts`. Re-proof: proof/growth/2026-10-31-wave43-reprove-D-08/README.md.
