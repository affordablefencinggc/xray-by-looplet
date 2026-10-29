# D-08: Viewports and per-view scale re-proof

Row status remains verified; the checklist was not edited. This proof exists because I-14 changed src/studio/architect/ArchitectSheets.tsx.

Code commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a.
Harness copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-08/browser/d08-viewport-scales.mjs (D-15 also copies its seed). Copy SHA-256: 411C6E5EE6476BAC5DCAB0FF6544012E7AB21A2B1FD5EEBD2D985030006958F3.

## Result

The unchanged browser harness passes at desktop 1280x800 and tablet 834x1112 with no browser errors. Each viewport keeps its own scale through export and reload. Hand check for the 9000x6000 mm demonstration plan: 1:50 gives 180x120 mm, 1:100 gives 90x60 mm, and 1:200 gives 45x30 mm. pdfjs-dist finds the 50, 100, and 200 scale line segments only in their corresponding PDF viewports. A1 PDF size 841x594 mm is 2383.94x1683.78 points, rounded to 2384x1684.

Run result JSON is in browser/. Run log: tests/run.log.
8 checks (4 at each viewport); 6 captures; every screenshot opened and read.
D-08 code pin: code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a; code src/studio/architect/ArchitectSheets.tsx; re-proof proof/growth/2026-10-30-codex1-reprove-D-08/README.md.

No new library, production, native, or customer-data claim. Jev review is pending; no owner approval is claimed.