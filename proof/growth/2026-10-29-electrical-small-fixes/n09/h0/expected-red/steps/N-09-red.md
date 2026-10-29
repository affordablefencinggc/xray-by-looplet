# N-09 H0 - reused controls terminal

The test-first red run is on the existing controls/I/O schedule engine. Two complete, separately sourced rows use different tags and channels but the same device and terminal. The required finding is `duplicate-control-terminal`, scoped to the device/terminal pair and carrying both tags, channels and source references. Repeating the same terminal label on a different device remains allowed.

The focused run failed because the engine returned `consistent: true` for the reused device terminal and because the issue text formatter has no actionable sentence for this finding. The distinct-device case passed. No application code was changed for this checkpoint.

No drawing, PLC project or hardware was used or checked. These synthetic rows prove identifier consistency only and do not qualify a controls design.
