# D-07: Title blocks and templates re-proof

Row status remains verified; the checklist was not edited. This proof exists because I-14 changed src/studio/architect/ArchitectSheets.tsx.

Code commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a.
Harness copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-07/browser/d07-title-blocks.mjs (D-15 also copies its seed). Copy SHA-256: 480D6BAD0A527FF8899AAB7B0BDF6B012D77CCDFD71DC63330B3F9EE2F811BB5.

## Result

The unchanged browser harness passes at desktop 1280x800 and tablet 834x1112 with no browser errors. Short metadata is fully shown; long A3 metadata truncates with an ellipsis before the sheet number; A1 admits more text; restored values survive reload. pdfjs-dist reads the vector PDF at each paper size. Hand check: A3 420x297 mm times 72/25.4 gives 1190.55x841.89 points, rounded to 1191x842; A1 841x594 mm gives 2383.94x1683.78 points, rounded to 2384x1684.

Run result JSON is in browser/. Run log: tests/run.log.
12 checks (6 at each viewport); 10 captures; every screenshot opened and read.
D-07 code pin: code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a; code src/studio/architect/ArchitectSheets.tsx; re-proof proof/growth/2026-10-30-codex1-reprove-D-07/README.md.

No new library, production, native, or customer-data claim. Jev review is pending; no owner approval is claimed.