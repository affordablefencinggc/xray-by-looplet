# Wave 30 harness setup note

The first source-switch attempt stopped at the HEAD assertion before changing any product file. This branch includes the wave 29 proof checkpoint and wave 30 merge commit, so HEAD is `f28ef77e00bf16f5a0f48bd5106e3501e2c16360`, with requested integration `b2ad468e9f0edb16d50d1bb50d1c45731226f8d0` as an ancestor. The harness now records and checks both pins. The failed assertion is retained in `setup-failure-head-pin.log` and `.exit`; no browser run was launched by that attempt.

A second harness setup attempt stopped before launching a browser because a broad string replacement changed the expected branch name. The actual branch is still `feature/electrical-n10-wave29-reproof`; the harness now checks that name. Its log and exit code are retained in `setup-failure-run-branch.log` and `.exit`. The source restoration completed successfully (`source-restore-wave30.exit` is 0).

A third preflight attempt launched no browser: the branch-name check had just been corrected, but the source still needed to be switched to the expected-red baseline. The runner rejected the N-10 files at its content check, and the subsequent restore correctly refused because no source switch had occurred. Both logs and exit codes are retained; the working source remains at the wave 30 checkout commit.

A fourth setup attempt stopped in `run-fast-cdp.ps1` because the copied browser harness pointed at a renamed proof directory. No browser session was started. The source restore completed successfully. The runner now uses the existing wave 29 proof root with new wave 30 output paths. Logs are retained as `setup-failure-scenario-root*`.

The first verifier run stopped while parsing the PowerShell-generated CPU-cap JSON because it carried a UTF-8 byte-order mark. The verifier now strips that marker before parsing; no application or proof evidence was changed by the failed check. The failure output and exit code are retained as `verification-attempt-bom.log` and `.exit`.

The wave 30 verifier first stopped on a BOM-prefixed PowerShell JSON file; its first correction still escaped the BOM pattern. Both attempts are retained in `verification-attempt-bom*.log` and `.exit`. The final verifier now strips the UTF-8 BOM and passes.
