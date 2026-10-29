# T-13 re-run after U-11 delivery 1 (w-services, 2026-10-29)

Why: U-11 delivery 1 (code commit e00609835, branch feature/ux-units from 9c3887642) changes files this row lists. Lengths
and areas can now be shown in imperial when chosen, metric stays the default, and the CSV quantity column headers name
their unit. This re-run is in metric, the default.

Result: PASS at desktop 1280x800 and tablet 834x1112. It ran at 3dda57778 with a clean source tree against the dev server at
127.0.0.1:8131. The harness is copied from proof/growth/2026-10-29-reprove-T-13/browser with one change: the CSV quantity columns are looked up by their new names, which carry the unit (for example "Quantity (m or m2 or ea per Unit)"). Values and every other assertion are unchanged. A comment at the top of the harness says so. I opened and read the end-state capture at each size, where the row has captures. T-13 is a CSV
download and reopen with no capture; its reports are in runs/.

Proposed register change: the code commit citation for T-13 becomes e00609835, with this package as the added proof.
