# Floor Lab active drawing binding

## Scope

Replace the fixed illustrative apartment as the default `/floor-lab` experience with an interactive model generated from the active, hydrated project drawing and selected PDF sheet. Keep project, drawing hash, and sheet identity together through tracing and inferred wall framing. Never show a prepared model, another project's model, or a stale asynchronous result as the current drawing.

## Change

- Added an exact-source gate for hydration/recovery state, active project/document identity, verified document hash and bytes, readiness, supported PDF type/size, and selected sheet.
- Added a project-bound Floor Lab route for both web and desktop shells. It traces the current sheet, displays the interactive source model, derives optional framing from that trace and the device's framing defaults, and discards stale responses after project/document/page changes.
- Added clear restoring, unavailable, and unsupported states instead of silently substituting a sample building. Renamed the old authored apartment view to `IllustrativeFloorConstructionDemo`; the project route does not mount it.
- Added responsive Floor Lab styling and 44 px minimum controls for the narrow-screen route.

## Verification evidence

- Focused source-binding unit tests: 4/4 passed: `../source-tests.log`.
- Full source suite: 2,433 tests across seven batches, zero failed, zero skipped: `../source-tests.log`.
- TypeScript: exit 0: `../typecheck.exit-code.txt`, `../typecheck.log`.
- Production build: exit 0: `../build.exit-code.txt`, `../build.log`. The build log records that database migration was skipped because `DATABASE_URL` was not set; no remote database migration is claimed.
- Isolated Fast CDP browser proof r3: 30/30 operations passed, zero browser errors, zero cleanup errors: `../browser-r3/browser-results.json`, `../browser-r3/launcher-results.json`.
- Browser proof verifies that an empty project shows no sample model; switching from synthetic project A to B clears the old model during tracing; a late project A response is discarded after project B sheet 2 renders; the selected project/drawing/sheet is shown; the 3D canvas is interactive; desktop 1280 × 800 and mobile 390 × 844 have no horizontal overflow; and all tested mobile controls are at least 44 px.
- Visually inspected captures: `../browser-r3/floor-lab-empty-no-sample.png`, `../browser-r3/floor-lab-project-b-page-2-desktop.png`, and `../browser-r3/floor-lab-project-b-page-2-mobile.png`.
- Synthetic fixture scenario: `../scenario.json`. It contains no customer plan or address. Its wall-framing endpoint deliberately returns unavailable, proving the source trace remains visible without substituting framing from another source.

## Limits and checklist

- The route currently generates models from PDF source drawings up to 30 MB and 100 pages. Other source formats report unsupported.
- Wall framing is inferred display geometry based on traced walls and local framing defaults; it is not a structural design or a takeoff quantity source. The browser proof did not validate successful wall-framing service output.
- This topic does not implement the full slab, services, land, foundation, or plan-by-plan construction sequence. No A–Z requirement row was checked or modified.
- Existing unrelated dirty files and proof collections were left untouched.

## Checkpoint

`floor-lab-active-source-binding`
