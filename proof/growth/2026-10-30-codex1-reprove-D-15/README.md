# D-15: Visual and vector revision delta re-proof

Row status remains verified; the checklist was not edited. This proof exists because I-14 changed src/studio/architect/ArchitectSheets.tsx.

Code commit: ae59e901dbc3c539588fbcc54efa8be733ff6b7a.
Harness copied unchanged from proof/growth/2026-10-29-exchange-reprove-D-15/browser/d15-chrome-audit.mjs and d15-seed.mjs (D-15 also copies its seed). Copy SHA-256: 7DD02EFCF74634368703AFC1487CDCE6C4D7EAD3AED09E5881E52EDE70C1315E; seed 60A2C4F59E1ACCE5C389A5132AA64A91B30FEEAEFC12FA2C0AE466FCFF0760BF.

## Result

The unchanged browser harness passes at desktop 1280x800 and tablet 834x1112 with no browser errors; saved issue records are byte-identical before and after comparison. Hand check: Rev A total wall run is 36 m of authored walls plus the 2 m screen = 38 m. Rev B removes 2 m, lengthens Wall 1 by 2 m, and adds a 4 m partition, producing 42 m; +4/38 is 10.526%, displayed as 10.5%. Rev A to B reports +16.44 m2, B to the working draft reports +1.78 m2, and +16.44+1.78=+18.22 m2. The added partition is 4x2.7=10.8 m2; 5% waste gives 11.34 m2 times $65 = $737.10. The removed screen is 2x2.4=4.8 m2 times $40 = $192.00. Net cost change is $737.10-$192.00=+$545.10. Per-layer displayed area deltas are rounded to 0.01 m2 and can differ from the aggregate by 0.01.

Run result JSON is in browser/. Run log: tests/run.log.
12 checks (6 at each viewport); 14 captures; every screenshot opened and read.
D-15 code pin: code commit ae59e901dbc3c539588fbcc54efa8be733ff6b7a; code src/studio/architect/ArchitectSheets.tsx; re-proof proof/growth/2026-10-30-codex1-reprove-D-15/README.md.

No new library, production, native, or customer-data claim. Jev review is pending; no owner approval is claimed.