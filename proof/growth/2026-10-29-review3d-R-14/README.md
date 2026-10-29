# R-14 Image/video export and accessibility: re-run on current integration (w-services, 2026-10-29)

Acceptance: "Output is legible and controls support keyboard operation."

Base: integration e36bd114, branch `feature/review3d-rows`, run at 7870a5e36 with a clean source tree (no application change from e36bd114).
Harness `browser/r14-current-reproof.mjs` is codex-b's (proof/growth/2026-10-28-r14-current-reproof), unchanged; outputs go here.

## Run

Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, dev server 127.0.0.1:8131: the plan trace, the authored design in the 3D
viewer and the Design workspace's 3D view are each reached and driven with the keyboard (Tab to the canvas, arrows pan, Shift+arrows orbit,
+ and - zoom, Home fits, the Plan and Fly buttons), and each exports a PNG that is decoded and compared with the canvas.

- `browser/r14-current-green.json` and `browser/green.log`: PASS, 6 walks, 126 checks, 24 captures, 6 PNG exports (`exports/`).
- Captures read: the focused-canvas, keyboard-driven, panned-away and plan/fly captures, and the exports (the plan trace PNG and the Design
  3D view PNG show the model clearly on a plain background).
- No expected-red run was repeated; codex-b's package has them.

## Limits (unchanged)

- Video export is not part of the product (QA screen recording only); the AI render download was not walked.
- Screen-reader use was not exercised.
- "Legible" is judged by the PNG's structure (canvas-width PNG, model inside it) and by eye on the exports.

## Final re-run on the branch code

Re-run at aecf38d9b (branch tip with the R-06, R-07 and R-11 code; clean source tree), dev server 127.0.0.1:8131: PASS, 6 walks, 126 checks, 24 captures, 6 PNG exports (`browser/green.log`). Captures and the two changed
exports read again. Seen in the authored-design export: its footer says "Curated approximate reconstruction / changes: source drawings
converted to 3D", which does not describe a designed model (reported, not changed here).

## Proposed register wording (R-14)

partial. "On the plan trace, the authored design in the 3D viewer and the Design 3D view, at desktop 1280x800 and tablet 834x1112, the canvas
is reached with Tab and driven with the keyboard (pan, orbit, zoom, fit, Plan, Fly), and each view exports a PNG of the canvas that is decoded
and compared with what the canvas shows. Re-run on e36bd114: proof/growth/2026-10-29-review3d-R-14/README.md. Remaining: no video export;
the AI render download and screen readers are not walked."
