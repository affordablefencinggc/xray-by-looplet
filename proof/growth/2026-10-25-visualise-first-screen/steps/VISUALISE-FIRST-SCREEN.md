# Visualise first screen: the 3D model is what shows

From the first-screen survey (`proof/growth/2026-10-25-panel-sizes/SURVEY-FIRST-SCREEN.md`: Visualise canvas at y 562, 193 px of 480 visible, 394 px above it) and the Chrome re-walk 21 (the SHOW row added by the kind toggles cost another 56 px).

## What was above the model (desktop 1280x800, printed-scale fixture, framing refused so its message shows)

App rows to y 168, the source tabs, an "Active job" bar (a selector with a single choice), the viewer heading and controls, the plan summary line, the framing message, then the model's own header with the SHOW row on its own line. The canvas began at y 562.

## What changed

- `src/studio/LiveWireframeViewer.tsx`: once the 3D model is on screen (model view with a trace) the plan summary line and the framing summary and notes are rendered under the model instead of above it. While nothing is displayed (tracing, failed, 2D view) they stay above as before. Error and progress messages are unchanged and stay above.
- `src/studio/SourceModelViewer.tsx`: the SHOW toggles no longer take their own full-width row; they flow on the row of the view buttons (and wrap on a narrow window).
- `src/studio/SourceBuildingViewer.tsx`: the "Active job" bar is not drawn when the live trace is the only model that can be chosen (no prepared reconstruction, no authored design). With a second model, or when live generation is unavailable (its message), the bar is drawn as before.

## Proof

- Browser, desktop 1280x800 and tablet 834x1112 (`browser/first-screen.json`, `runs/`): share of the canvas visible on the first screen, nothing scrolled.

  | | before | after |
  |---|---|---|
  | desktop canvas top | y 562 | y 407 |
  | desktop canvas visible | 193 of 480 px (40%) | 348 of 480 px (72%) |
  | tablet canvas visible | 435 of 667 px (65%) | 607 of 667 px (91%) |

  The harness asserts at least 60% at both sizes, that the plan summary line still exists and sits under the canvas and can be scrolled into view, and on desktop that the SHOW toggles share the row of the Isometric button.
  Captures inspected: `runs/desktop-1280x800/01-first-screen.png` and `runs/tablet-834x1112/01-first-screen.png`.
- Red run against the integration build without the change (`browser/first-screen-red.json`): 193 px, 40%, the SHOW row 52 px below the view buttons, the summary line above the canvas.
- Still green against this build, both sizes: Visualise canvas room, scroll reach, wheel guard, trace visibility, R-05 Show on the plan and its polish, framing messages, locked scale, always-ask and discovery.
  (always-ask and discovery fail on a bare `vite dev` server only because it has no `/api/auth/get-session` route, which they count as a console error; they pass on the app's own dev server, with this change and without it.)
- `npx tsc --noEmit` clean; `proof:expiry` checked after committing.

## Limits

- Measured on the synthetic printed-scale plan. A real plan that frames its walls shows no framing message, so it has a little less above the canvas than this fixture; a plan with long notes shows them under the model.
- The Takeoff and Design first screens (survey items 1 and 2) are another chat's work and are not part of this.
- The plan summary line is now under the model: a person looking for the verified scale and wall counts scrolls once. The text, the "How this model was generated" notice and the scale source wording are unchanged.
- `proof:expiry` after this change flags two partial rows whose pinned code is `SourceBuildingViewer.tsx`. R-14 was re-proved (PASS 11/11, pinned). R-08 was NOT: its browser harness fails on the unchanged integration build as well, so this change is not the cause.
  Its check "a designed model holds no snapshot" is timing-dependent: the designed scene does publish a model view (`documentId` "designed"); `Studio.tsx` only invalidates views when the active document changes, so whether the view is gone when the harness looks depends on that race. `recordModelView` is what refuses a designed view. R-08 stays partial and flagged stale until its harness asserts the refusal instead; handed to the features and proof chat.
- No Jev review, no production or native claim.
