# T-09 re-run after U-11 delivery 1 (w-services, 2026-10-29)

Why: U-11 delivery 1 (code commit e00609835, branch feature/ux-units from 9c3887642) changes files this row lists. Lengths
and areas can now be shown in imperial when chosen, metric stays the default, and the CSV quantity column headers name
their unit. This re-run is in metric, the default.

Result: PASS at desktop 1280x800 and tablet 834x1112. It ran at 3dda57778 with a clean source tree against the dev server at
127.0.0.1:8131. The harness is unchanged, copied from proof/growth/2026-10-29-reprove-T-09/browser. I opened and read the end-state capture at each size, where the row has captures. T-13 is a CSV
download and reopen with no capture; its reports are in runs/.

Proposed register change: the code commit citation for T-09 becomes e00609835, with this package as the added proof.

Tablet attempts: two. Attempt 1 passed every assertion but logged "Failed to load resource: net::ERR_FILE_NOT_FOUND",
which this harness counts as a failure; it is kept in attempts/tablet-attempt-1. Attempt 2 was clean and is the recorded
run. This is the same intermittent error seen in earlier re-runs before U-11. Its cause is not proven.
