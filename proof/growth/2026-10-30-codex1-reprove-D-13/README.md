# D-13: Batch printing and issue sets re-proof

Row status remains verified; the checklist was not edited. This proof exists because I-14 changed src/studio/architect/ArchitectSheets.tsx.

Code commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a.
Harness copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-13/browser/d13-issue-sets.mjs (D-15 also copies its seed). Copy SHA-256: DA3029AC40D5509CA3BE3D29A8C93364D8B5BA16F873F2E4C58A54F012A00091.

## Result

The unchanged browser harness passes at desktop 1280x800 and tablet 834x1112 with no browser errors. After making 3 sheets and selecting in reverse click order, the reviewed order is A-101 then S-002 and S-003 remains unselected. Independent PDF reading finds 3 pages: the register followed by the 2 selected sheets. An edit makes the review stale and disables export; the recorded issue survives reload.

Run result JSON is in browser/. Run log: tests/run.log.
10 checks (5 at each viewport); 10 captures; every screenshot opened and read.
D-13 code pin: code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a; code src/studio/architect/ArchitectSheets.tsx; re-proof proof/growth/2026-10-30-codex1-reprove-D-13/README.md.

No new library, production, native, or customer-data claim. Jev review is pending; no owner approval is claimed.