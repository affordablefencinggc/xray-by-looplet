# Plan view of the source-model viewer can be steered (fix, R-03 family)

Daniel, 2026-11-07, Visualise > 3D viewer > Generated wall framing, the Plan pill pressed: "in this mode the movement is near impossible to control".

Branch `feature/fix-plan-camera-1107`, fix commit `3e01764ae394fc724acb4e91879ae85a30fd92fe` (code only). Worker wk-r14.

## Cause

`SourceModelViewer.tsx` `positionCamera("plan")` set `camera.up = (0, 0, -1)` with the camera straight above the model. three 0.185.1 `OrbitControls` reads its orbit axis from `camera.up` when it
is CONSTRUCTED (`OrbitControls.js:406`), and the viewer constructs it while `up` is (0, 1, 0). So the controls swung the camera about world Y while `lookAt` rolled the picture about the new
up: a quarter turn put the model on its side, a half turn upside down. Measured on the real page (desktop and tablet, plan trace and generated wall framing): world vertical reads 0.643
SIDEWAYS at a 40 degree tilt (a level camera shows 0 sideways and 0.643 up), 0.959 sideways at 73 degrees, and negative (upside down) at the half turn.

## Fix

- `src/studio/planCameraPose.ts` (new): the Plan camera keeps `up = (0, 1, 0)` and sits `center + (0, 2.8 extent, 0.01 extent)`, a hair (1 percent of the extent) south of straight
  above. The plan still reads north-up (north is -Z) and the horizon stays level at every spin. `levelRecordedCamera` restores a Plan view recorded with the old up (0, 0, -1) with up +Y,
  moved the same hair south when it looked straight down; a view whose up is already +Y is restored exactly as recorded.
- `src/studio/SourceModelViewer.tsx`: `positionCamera("plan")` and `restoreCamera` use them (9 lines). Wheel zoom and the meaning of the left drag in Plan are NOT changed (owner decisions).
- Shared by the three modes of this viewer (plan trace, generated wall framing, source-linked components); the journey covers the first two.

## Evidence

1. Unit suite `src/studio/planCameraPose.test.ts` (14 tests; drives three's real OrbitControls, built first with up +Y, then the plan pose, then `_rotateLeft` / `_rotateUp`, the controls' own drag
   handlers): horizon level at spins 0/90/180/270 x tilts 40 and 75, a hair south of the pole, an old recorded Plan view restores level and north-up at four spins, an already-level record is restored
   exactly, a rotated old record keeps its position, and a source-scope check on the viewer.
   - `tests/unit-red-module-missing.log` (module absent), `tests/unit-red-before-fix.log` (old pose: 8 behaviour failures, exactly the numbers above), `tests/unit-green.log` (14 pass).
   - Broken on purpose, each red, restored byte for byte (blob hash compared): `tests/unit-red-fix-broken-up.log` (6 red), `-offset.log` (1 red), `-restore.log` (2 red).
2. Browser journey `browser/plan-orbit-journey.mjs` at desktop 1280x800 and tablet 834x1112, headless Chromium, REAL pointer drags and key presses, on both the automatic plan trace
   (Synthetic-Printed-Scale-Plan.pdf) and the generated wall framing (Synthetic-Junction-Inside-90.pdf, 705 parts). After every move it reads the camera the viewer publishes (position, target, up:
   the camera Record camera keeps) and works out, with plain vector arithmetic written in the harness, where world vertical points on the screen. A level camera tilted `polar` degrees from the top
   shows sin(polar) up and 0 sideways. Stages: S0 isometric as opened; S1 Plan pressed (up +Y, north-up, a hair from the pole); T40 and T75 tilt by vertical drags then four quarter-turn spins by
   horizontal drags; K1 fifteen Shift+ArrowLeft presses; I1 Isometric again (control); R0/R1/R2 an OLD Plan record (see below).
   - Red before (old pose swapped in behind the same two functions): `tests/journey-red-before-desktop.log`, `-tablet.log`: 60 of 94 pass, 34 fail per size (plan-camera-up, hair-south, and horizon /
     world-vertical at the quarter turns of T40, T75, K1 and R2; plan trace 20, framing 14).
   - Green after: `tests/journey-green-desktop.log`, `-tablet.log`: 94 of 94 pass at each size.
   - Fix broken on purpose (the plan `up` and the restore `up` both set back to (0, 0, -1); the offset kept): `tests/journey-red-fix-broken-desktop.log`, `-tablet.log`: 62 of 94, 32 fail per size, hair-south stays
     green as predicted. (Prediction written first said R1/R2 would stay green; the sed also broke `levelRecordedCamera`, so R1 up and R2 went red as well. Logged, not hidden.)
   - The fix was restored from a scratch copy and the file's git blob hash compared (84d66a8eb7a1... both) before each green run and after the break; the committed blobs equal the files that were run
     (`planCameraPose.ts` 84d66a8eb7a1, `SourceModelViewer.tsx` bbc53a0e34fa, `planCameraPose.test.ts` f4bfc21ba684).
   - Phone 390x844 (plain viewport, look only; the multi-view device frame cannot host the app headless): `tests/journey-look-phone.log`: 94 of 94 read level, recorded as observations, not pass or fail.
3. The old record (R0 to R2, plan trace): the Record camera button keeps a Plan view; the stored record is rewritten the old way (position straight above, up (0, 0, -1)); the session is told it is
   another source (it drops its copy, the stored record is untouched) and the app's own `loadRecordedModelView` reads the stored one back (`loadedUp [0,0,-1]`); the Render page's Restore camera in Model is
   clicked. Result: up +Y, north-up 1.000, 0.205 degrees from the pole, 63.22 units away (recorded 63.22), and the restored view then tilts and spins level (R2).
4. Typecheck `tests/typecheck-final.log` exit 0; `tests/unit-viewer-suites.log`: 88 of 88 pass across the new suite and every suite that reads the viewer (canvasBlank, componentsRecord, framingMessage,
   glossary, materialTransparency, orbitKeyboard, traceRecord, viewerSectionBounds, waitingNotes, modelViewSnapshot).
5. Expiry map `tests/code-list-rows.mjs` -> `tests/code-list-rows.out.txt`: rows whose Code lists name the viewer file, by both methods.

Captures (all opened and inspected): `runs/before` (red), `runs/green`, `runs/broken` (red); the same files are filed in the screenshot library under R/R-03/2026-11-07 with labels plancam-before,
plancam-fixed and plancam-broken. Looked at: desktop and tablet S1 plan pressed (north-up straight-down plan), T40-spin1 before (grid on its side, model rolled) and after (level), T75-spin2 after (level,
low angle), framing T40-spin1 and -spin2 before and after at desktop and tablet, R1 restored old record at desktop, tablet and phone, phone S1 and framing T40-spin1.

## Observations (not changed here)

- A Plan view recorded before this change (up (0, 0, -1)) no longer equals the live Plan camera (up +Y, a hair south), so `recordedViewForExport` will not treat the live view as the saved one until it is recorded again.
- A saved view of the generated wall framing is refused by the app as "taken of an earlier trace" even in the same session after leaving the viewer for the Render page and coming back
  (the scene digest carries the model revision, which differs when the viewer opens again; `traceRestoreAction`, untouched). The journey therefore proves the old-record restore in the plan trace, which
  shares `restoreCamera`, and records the framing refusal as an observation (`restore-refused-by-the-app`). `browser/diagnostic-framing-record-stale-after-reload.json` is an earlier probe of the same limit.
  This looks like a pre-existing R-08 defect for the framing mode; it is not fixed here.
- On a 390 wide phone the viewer's canvas starts below the fold on the plan trace page (existing layout), so the S1 capture shows only the top of the plan.
