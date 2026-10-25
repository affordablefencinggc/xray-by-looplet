# A roof whose pitch is on another sheet no longer makes the whole 3D model be refused

Found by running Daniel's own plan (a multi-sheet set; the plan is sheet 6 and its roof pitch is on sheet 7) through the app on the current integration build. The Visualise screen showed "No automatic 3D plan model is available yet" with the reason "Python trace result does not match the active document and selected sheet." The plan itself traces fine.

## Cause

The tracer reads a roof pitch from a notes or elevations sheet and, correctly, builds the roof on the plan sheet while citing that other sheet as evidence: the roof object carries a reference on sheet 6 and another on sheet 7, and the scene lists sheet 7 among its source sheets with the role "roof-note". The server's result check (`validatePlanTraceResult` in `src/lib/planTrace.server.ts`, from 17 Oct) refused any object that had a reference on a page other than the selected plan sheet, so the answer was discarded with HTTP 422. It shows only on a plan set whose roof pitch note is on another sheet, which a real plan set often is.

## What changed

- `src/lib/planTrace.server.ts`: an object must have its first reference on the selected plan sheet; any further references must be on sheets the scene itself declares (`sourceSheets`). A reference to a sheet the scene does not declare, or an object whose first reference is on another sheet, is still refused. The other checks (same PDF, selected page really among the sheets, selection mode) are unchanged.
- `src/lib/planTrace.server.test.ts`: one new case (a roof with a second reference on a declared "roof-note" sheet is accepted; an undeclared sheet and a leading other-sheet reference are refused). It fails on the old check and passes now.

## Proof

- Fixture, synthetic: `fixture/Synthetic-Plan-With-Roof-Note-Sheet.pdf` (written by `fixture/make-fixture.mjs`): sheet 1 the printed-scale wall plan, sheet 2 a notes sheet with "HIP ROOF" and "ROOF PITCH 15 DEGREES". The tracer returns the roof with references on sheets 1, 2, 2, exactly as it does for the real plan.
- Browser, desktop 1280x800 and tablet 834x1112 (`browser/roof-note-sheet.json`, `runs/`): the plan trace answers 200, the 3D canvas is drawn, the parts line counts the roof, and the roof's label and assumption carry the 15.0 degree pitch read from the notes sheet.
  Capture inspected: `runs/desktop-1280x800/01-visualise.png`.
- Red run against the build without the change (`browser/roof-note-sheet-red.json`): the plan trace answers 422 and the screen shows the "does not match" message and no model, the same failure as the real plan.
- On the real plan, run locally and not committed (only counts are recorded here): with the change the model builds in about 8 seconds, sheet 6 automatically selected from 10 sheets, 25 wall runs, 13 openings, 39 source-linked objects, 1:50 verified calibration, a hip roof at 15 degrees, and wall framing of 568 timber parts; on desktop 65% of the canvas is visible on the first screen (91% on tablet).
- Also still green: always-ask, discovery, locked scale and framing messages (on the app's own dev server). `npx tsc --noEmit` clean; planning suites pass; `proof:expiry` checked after committing.

## Limits

- The check now trusts the scene's own list of declared sheets. A scene that declares a sheet and cites it for something other than evidence would pass; what a cited sheet is for is not checked here.
- The engine decides what a supporting sheet is (only "roof-note" exists today); other kinds of cross-sheet evidence were not tried.
- The real plan is a customer drawing: no capture of it is in the repository.
- No Jev review, no production or native claim.
