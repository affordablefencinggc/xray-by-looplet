# D-08 current-code re-proof

D-08 harness copied unchanged and passed at tree
6e0e80e59a6df5ef1da1c8dca5604f1c576c8629: desktop 1280x800 and tablet
834x1112. It reports 8 checks, 6 captures and zero browser errors.
All six captures were opened and read.

The PDF operator reader measures a 9000 x 6000 mm plan at scales 1:50,
1:100 and 1:200. Expected paper lengths are 180, 90 and 45 mm
horizontally; 120, 60 and 30 mm vertically. The 1:50 horizontal measure
is 510.24 pt and the 1:100 measure is 255.12 pt. The PDF contains only
the selected viewport's own scale in each frame. Changing one scale leaves
the others independent, and the settings persist after reload. See
browser/d08-viewport-scales.json and tests-d08-wave37.log.

Pin: Code commit 6e0e80e59a6df5ef1da1c8dca5604f1c576c8629.
Code: src/studio/architect/sheets.ts;
src/studio/architect/ArchitectSheets.tsx;
src/studio/architect/sheetExport.test.ts.
Re-proof: proof/growth/2026-10-30-exchange-i08-reprove-D-08/README.md.

Proposed register wording: keep D-08 verified for independent per-viewport
scales and PDF operator measurements on the tested plan. It is not a
100-percent printer calibration or production/native claim.
