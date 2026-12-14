# Verification and local processes

Web-only scope in the t1 clone on feature/architect-stair-direction-dec12. Source changes are in bddd598e9 and 168fc4b55. `git diff --check c5e41f64c 168fc4b55` was clean. A local binary-safe diff at `test-results/Hillside-Studio/changes.patch` passed `git apply --check --reverse`. No remote push, native package, online installation or deployment.

## Executed checks

| Check | Observed result |
| --- | --- |
| npx tsc --noEmit, VITE_AUTH_ENABLED unset | Exit 0, empty diagnostic log |
| node scripts/check-banned-dependencies.mjs | Banned dependency check passed. |
| node scripts/check-build-bootstrap-integrity.mjs | Build bootstrap integrity check passed (6 config files scanned). |
| npm run test:src with PYTHONUTF8=1 | [19 batches, 7,242 passes, one opt-in skip, zero failures or cancellations](../test-summary.txt) |
| XRAY_SOURCE_ENGINE_TESTS=1 node --experimental-strip-types --test src/lib/sourceGeometry.server.test.ts | [All three passed, including the skipped bridge and cancellation case](../bridge.txt) |
| PYTHONPATH=engine/python python -B -m unittest xray.test_facade_study xray.test_study_landscape xray.test_source_building xray.test_presentation_model -v | [26 passed](../python.txt) |
| npm run build with VITE_AUTH_ENABLED=false | [Exit 0 with 20% CPU cap](../build-cap.json), client index-VYt8jEJB.js. Warnings included Node DEP0190, externalised modules, plugin timing and chunk size. No DATABASE_URL migration. |

The first Windows source run hit a text-encoding error in a DXF subprocess. The passing runs set UTF-8 in that process tree. No source test was disabled. The final full logs and the build helper are kept locally in `.codex/studio-dec14/verification`. The [model screenshots](ui.md) show layout and the [study screenshots](viewer.md) show lighting and geometry. Test results and Job Object evidence are independent of those images.

## Interactive audit

[Playwright audit script](../audit.mjs) runs Chromium with WebGL in an isolated context, including the shared multi-view-audit injection via CDP. The simultaneous device frames were 390 × 844 and 820 × 1180 inside a 1440 × 900 desktop. Screenshots include the device toolbar and normal read-only banner. For the model comparison `STUDIO_FIXTURE` points at the same authored coastal villa fixture on each run. A browser-context-only read adapter supplies the fixture without saving a project. For the new study `STUDY_FILE` points at Hillside-Garden.json. The variants run starts at Hillside-House.json.

Final samples across [model](../after-model.json), [Design](../after-design.json), [Renders](../after-render.json), [study](../after-study.json), [variants](../variants-study.json) and [corner](../corner-study.json) had zero console or page errors and zero document horizontal overflow. One cancelled document navigation (net::ERR_ABORTED) per run was recorded when mounting the audit frame, also present on the baseline. No failed bundle requests in those records. The viewport checks cover these specific states. They do not certify every screen, physical GPU or export.

## Local session log

Owner codex-studio-dec14, host DANIELS. The first development launcher for loopback 8146 (node 52740, 19:52:33 Brisbane) exited on its own. The replacement ran `node scripts/with-app-env.mjs node .studio-local/preview.mjs` at 19:52:51, node 59496, cmd 59736 and Vite 57080. After the development checks the file-based stop completed at 20:01:12. Its port and processes were absent on recheck. Playwright closed the task browsers. The two implementation builds ran npm under capped Windows jobs (57440 at 10:02:26 UTC and 49960 at 10:10:33 UTC). Each exited with zero remaining child processes.

Existing listener 59292 on 127.0.0.1:8080, started 19:35:43 Brisbane, was retained. Automatic approval review blocked replacement by policy. Its server has the original entry markup in memory. The [local entry generator](../preview-entry.mjs) writes a separate loopback preview file from the new server bundle. The verified route is [studio.html?pane=model](http://127.0.0.1:8080/studio.html?pane=model). The entry file lives in generated output and must be regenerated after rebuilding while the same preview process remains alive.

The root markup refers to index-D-OMP6pB.js, missing after the web rebuild. An isolated git archive of c5e41f64c was tested to see if the old asset names could be reproduced without disturbing this process. The first snapshot lacked two CAD fixture imports (60076, 10:19:09 UTC). With fixtures restored, parent dependency resolution (64080, 10:19:34 UTC) and a local copy of the installed modules (58728, 10:21:07 UTC) both built successfully under the same 20% cap. Neither reproduced the needed JS asset names. No assets were substituted. The ignored base snapshot and build logs remain under `.codex/studio-dec14/initial-client` because automatic approval review blocked cleanup by policy. Use the separate entry linked above for this build. The bare root remains stale.
