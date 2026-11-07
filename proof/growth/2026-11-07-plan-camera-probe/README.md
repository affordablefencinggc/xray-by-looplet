# Visualise Plan mode: why the camera cannot be steered (numeric probe)

Worker: w-editor (chat xray-engine-64). Date: 2026-11-07. Branch feature/editor-u10-naming. Read-only evidence for the chief and for wk-r14, who makes the fix on feature/fix-plan-camera-1107. No source file was edited. Nothing here ticks a row. Jev review is pending.

## The report

Daniel, 2026-11-07, with a screenshot of Visualise > 3D viewer > generated wall framing (Nangana DD, sheet 21 of 36, 2,680 parts) with the Plan pill pressed: "in this mode the movement is near impossible to control".

## Cause

`src/studio/SourceModelViewer.tsx`:
- line 527: `new OrbitControls(camera, renderer.domElement)` while `camera.up` is still the default (0,1,0). three 0.185.1 keeps its orbit axis from that moment: `node_modules/three/examples/jsm/controls/OrbitControls.js:406` `this._quat = new Quaternion().setFromUnitVectors(object.up, new Vector3(0, 1, 0))`, used in `update()` at line 695.
- lines 375-385, `positionCamera("plan")`: `camera.up.set(0, 0, -1)` and the camera straight above the model. (`"iso"` keeps `camera.up = (0,1,0)`.)
- So a drag still swings the camera about the world's vertical axis, but `camera.lookAt` rolls the view by the NEW up. Which way the view rolls depends on which side of the building the camera has been swung to.

## The probe

`orbit-plan-probe.mjs` (no browser, no dev server; `node proof/growth/2026-11-07-plan-camera-probe/orbit-plan-probe.mjs`) builds three's real OrbitControls the way the viewer does and drags it (`rotateLeft` for a horizontal drag, `rotateUp` for a vertical one). Output: `orbit-plan-probe.out.txt`. In short (tilt = degrees from straight above, spin = how far the camera was swung round the building):

| View | tilt 40, spin 0 / 90 / 180 / 270 | tilt 75, spin 0 / 90 / 180 / 270 |
|---|---|---|
| iso (the viewer's default) | level, level, level, level | level x4 |
| plan AS BUILT | level, ON ITS SIDE (roll 40 deg), UPSIDE DOWN, ON ITS SIDE (roll -40 deg) | level, ON ITS SIDE (75 deg), UPSIDE DOWN, ON ITS SIDE (-75 deg) |
| plan PROPOSED (below) | level x4 | level x4 |

So in Plan the horizon is level only on one side of the building; swing round and the model lies on its side or stands on its head. That is the "impossible to control" (Isometric never does it).

## The proposed fix (wk-r14's to make; tested only in the probe)

In `positionCamera("plan")`: keep `camera.up = (0, 1, 0)` and put the camera 1% of the extent south of straight above: `camera.position.set(center.x, center.y + extent * 2.8, center.z + extent * 0.01)`. The plan still reads north-up (screen up = -z = plan +y), and the horizon stays level at every spin (the third block of the table).

Things the fix has to look at that this probe did not:
- `restoreCamera` (line 678) copies a recorded `up` (`camera.up.fromArray(c.up)`): a Plan view recorded before the fix carries (0,0,-1); restoring it brings the roll back. Normalise on restore (or accept and say so).
- `publishTraceView` (line 659) records `camera.up`, and `traceViewInput` may check it for a plan view: look before changing what is recorded.
- `attachOrbitKeyboard` (`orbitKeyboard.ts`, the keyboard orbit and pan) works from the same camera; its Shift+arrow orbit and the arrow pan were not examined here.
- `SourceBuildingViewer.tsx:423` and `FloorConstructionStudio.tsx:241` set `up` to (0,1,0) and are not affected.
- Rows that list `SourceModelViewer.tsx`: R-01, R-02, R-03, R-05, R-07, R-08 (ticked) and R-09, R-14 (partial).

## Two other contributors (Daniel's decisions, not part of the fix)

- In the plan trace and framing views the plain mouse wheel does NOT zoom the model (Ctrl or Cmd + wheel does; `SourceModelViewer.tsx:528-531`, the hint under the canvas says so), because the canvas sits in a scrolling page.
- Plan mode still orbits on left-drag. A plan view usually wants left-drag to pan and the tilt to belong to Isometric. Asked of Daniel; no answer yet.

## What this does and does not show

Shows: with three's real OrbitControls and the viewer's own construction order, Plan mode as built rolls the view sideways or upside down depending on the side, and the proposed pose does not.
Does not show: a capture of the app (the real Nangana set needs the engine trace, which I did not run); the keyboard orbit; the recorded-view path; any touch input. The first look at the viewer's code and the first probe were done in the session scratch folder; this folder holds the cleaned-up probe and its output.
