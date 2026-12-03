# Development reload on the 4 December integration source

Six desktop reloads of the empty Drawings workspace reached the hydration marker in 769 to 872 ms on DANIELS. These were real document reloads in Chrome, with three fresh browser profiles across the runs. The device-frame control also identified why the default frame was blank. [Individual proof and captures](steps/SC-09.md)

Run the evidence check from the repository root with `node proof/growth/2026-12-04-finish-line-reload-diagnostic/verify.mjs`. It checks the source binding, recorded failures, screenshot dimensions and hashes, process cleanup, and the difference between the two frame modes. [Captured result](verification.log)

To repeat the live measurement on this Windows host with the existing locked project dependencies and Chrome, use `python proof/growth/2026-12-04-finish-line-reload-diagnostic/run-capped.py run-5` with a fresh run number. The launcher verifies its aggregate job cap before resuming the child. The diagnostic records every browser error and returns a failure status when one occurs. [Predictions](predictions.md)
