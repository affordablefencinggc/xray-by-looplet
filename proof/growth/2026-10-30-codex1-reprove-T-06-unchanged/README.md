# T-06 unchanged harness expected-red result

Code commit: c6f26bfe2a41b232723e5cec924eba11367e45e1
Code: src/studio/TakeoffItemsPanel.tsx; src/studio/TakeoffItemsView.tsx; src/studio/takeoffItems.ts
Run: browser/t06-trade-packages.mjs, copied unchanged from the T-06 proof harness.
Result: expected harness failure at 1280x800 and 834x1112 on http://127.0.0.1:8136/.

The UI and assignment checks pass through the CSV assertion. The unchanged harness assumes every CSV cell is quoted; it then parses valid unquoted numeric CSV cells as an empty value. The failure text is recorded in browser/t06.json. This is a harness parsing limitation, not a CSV exporter failure. A separately documented RFC4180-aware copy passes at proof/growth/2026-10-30-codex1-reprove-T-06/README.md.

Every one of the 18 failure-state screenshots in runs/ was opened and read. The 5 m + 4 m = 9 m totals and assigned rows remain visible at the failing assertion. No code was edited for this reproof and no claim is made that the unchanged harness passed.

Synthetic data only. No production, native, hardware or external spreadsheet application claim.
