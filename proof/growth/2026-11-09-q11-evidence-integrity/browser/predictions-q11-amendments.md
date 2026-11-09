# Amendments to predictions-q11.md (wk-r14, 2026-11-09), written before any red run

The committed predictions file is not edited; corrections are made here, and this file is committed before the first red run.

1. Break A1 says "Red at both sizes (8)" but lists seven checks (S2 x3, S3 x1, S4 x1, S5 x1, S6 x1). The list is the prediction; the count "8" was a miscount. The prediction is: exactly those seven checks red at each size, nothing else.
2. Break A1 said S1 stays green and named "S3:after-a-reload-the-stored-record-is-byte-for-byte-the-same" as green: that check compares the stored record before and after the reload (not to the downloaded bytes), so it stays green. Unchanged.
3. Build side: the second-folder build (build D, node_modules reached by a Windows junction) was NOT identical to build A (55 files differ, 35 names only in each). Cause found by reading the files: the bundler writes the relative path of each dependency into its output (`//#region ../xray-engine-w-services/node_modules/defu/dist/defu.mjs` in D, `//#region node_modules/defu/dist/defu.mjs` in A), so a folder whose node_modules is not at `./node_modules` builds different bytes. A second second-folder build (build D2) with a REAL copy of node_modules (robocopy, nothing installed) was then made; its result is in the README. No prediction was made for build D or D2; they are reported as found.
