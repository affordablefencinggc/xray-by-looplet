# D-13 reproof, wave 37

Code commit: 2ca7a7f1b453597380fcf238dbf86e4f252a7fce
Code changed by this branch: src/studio/architect/ArchitectSheets.tsx.
Harness: browser/d13-issue-sets.mjs, unchanged copy of proof/growth/2026-10-30-w-editor-reprove-D-13-c/browser/d13-issue-sets.mjs; SHA-256 9ebb8d9f2c9ea862421846b417d703376a1093dd7826d2030a0368fe9882c441.
Result: PASS, 12 checks across desktop 1280x800 and tablet 834x1112; 18 captures; 0 browser errors.

The harness selects sheets in reverse click order and verifies the reviewed print order, refuses a stale review after design change, reads the issue PDF, reloads the saved issue, and recreates earlier Rev A and Rev B PDFs. The reader checks the issue register and sheet page count, A3 420x297 mm page dimensions (1191x842 points), saved sign-off, replacement line and embedded LiberationSans fonts.

Manual PDF checks: 420*72/25.4 = 1190.55 points and 297*72/25.4 = 841.89 points. The sheet frame is 8 mm above the page bottom; the sign-off baseline is 10 mm, leaving 2 mm clearance. Its end at 296.81 mm precedes the scale bar at 306 mm by 9.19 mm. The supersession text baseline is 4 mm, below the frame. No Helvetica fallback was found. JSON and test log: browser/d13-issue-sets.json and tests/run.log. All 18 captures were opened and read.

Pin: Code commit 2ca7a7f1b453597380fcf238dbf86e4f252a7fce. Code: src/studio/architect/ArchitectSheets.tsx; src/studio/architect/issuedDrawingPdf.ts; src/studio/architect/issueHistory.ts. Re-proof: proof/growth/2026-10-30-exchange-i14-reproof-D-13-wave37/README.md.
Chief re-pin pending; no register edit or verified-row claim.
