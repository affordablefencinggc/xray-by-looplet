# D-03: Add and duplicate drawing sheets re-proof

Row status remains verified; the checklist was not edited. This proof exists because I-14 changed src/studio/architect/ArchitectSheets.tsx.

Code commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a.
Harness copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-03/browser/d03-add-duplicate.mjs (D-15 also copies its seed). Copy SHA-256: 272FD0BA39566311F6BB652CEBBB866DEFFF362E6540DEEB8DF1CE098D154D8A.

## Result

The unchanged browser harness passes at desktop 1280x800 and tablet 834x1112 with no browser errors. Add creates S-002; Duplicate creates S-003 with independent sheet and viewport identities. The copy changes to name Copy edited, paper A1, scale 1:100 while the source remains Drawing sheet 2, A3, 1:50. Reload retains all 3 sheets and the copy edit. No arithmetic beyond the printed sheet count and identities was required.

Run result JSON is in browser/. Run log: tests/run.log.
8 checks (4 at each viewport); 10 captures; every screenshot opened and read.
D-03 code pin: code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a; code src/studio/architect/ArchitectSheets.tsx; re-proof proof/growth/2026-10-30-codex1-reprove-D-03/README.md.

No new library, production, native, or customer-data claim. Jev review is pending; no owner approval is claimed.