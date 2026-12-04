# R-14 tick-prep: expected-red predictions (written before any red run, wk-r3d, 2026-11-11)

Each break is served to the browser through a Playwright route (browser/route-break.mjs) by rewriting the TRANSFORMED text of one module the dev
server sends. No file in src/ is edited. The journey files are the unchanged copies. A run counts as red only when the rewritten module was served
at least once at EACH size and the checks below, and only those, failed at EACH size.

| Break | Module | Claim it tests | Journey run | Predicted red at each size | Everything else |
|---|---|---|---|---|---|
| arrows-do-nothing | src/studio/orbitKeyboard.ts | controls support keyboard operation (the 3D canvas) | browser/r14-keyboard-walk.mjs --expect-red, once per size | the walk stops at its first arrow check: `arrow-left-pans` on the plan-trace walk (this walk throws at the first failed step) | the steps before it pass (canvas by Tab, focus indicator, name and description) |
| footer-lines-empty | src/studio/modelExportFooter.ts | output is legible (the model PNG footer) | browser/r14-export-a11y.mjs --only=export3d | every `authored-in-visualise...:footer-carries-text` check (the export of SourceBuildingViewer, which takes its footer lines from this module) | green: the plan-trace PNG (no footer), the Design workspace PNG (its own footer, designImage.ts), the decoders, sizes, model position, blank-view refusals |
| render-extension-always-png | src/studio/RenderStudio.tsx | output is legible and named for what it is (the AI render download) | browser/r14-export-a11y.mjs --only=render | `jpeg:file-name-matches-the-image-type`, `webp:file-name-matches-the-image-type` (2) | green: the PNG and large PNG names, the bytes equal the service's bytes, Tab reach, focus, refusals |
