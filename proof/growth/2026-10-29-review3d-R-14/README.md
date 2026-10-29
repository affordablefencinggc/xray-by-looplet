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

## Code: a designed model's PNG footer (commit 1d8b7ab31)

The authored design's export said "Curated approximate reconstruction / changes: source drawings converted to 3D / not for construction"
and printed its synthetic digest as "Source SHA-256", which does not describe a model drawn in Design (seen in the earlier exports).
- `src/studio/modelExportFooter.ts` (new): the three footer lines. A designed model (the viewer's `documentId` is "designed"): its name,
  "Authored design / designed in X-Ray, no source drawing / approximate, not measured from a PDF / not for construction", and "Model revision:
  <scene SHA-256>" (the revision issues and comparisons cite). A reconstruction's lines are unchanged.
- `src/studio/SourceBuildingViewer.tsx`: the PNG export draws those lines.
- Test in the registered `src/studio/modelViewSnapshot.test.ts`: the designed lines, no "reconstruction", "converted" or "Source SHA-256" in
  them; a reconstruction's and a licensed model's lines unchanged; the viewer draws these lines and no longer the old sentence.
  - `tests/footer-red-before-code.log`: red with the module returning the old wording for every model (1 failing).
  - `tests/footer-red-fix-broken.diff` / `.log`: the designed branch disabled: red (1 failing).
  - `tests/footer-green.log`: 38 of 38 with `SourceBuildingViewer.scope.test.ts`.
- Not changed: the downloaded file is still named "<name>-reconstruction.png" ("Designed model (no source drawing)-reconstruction.png").
  The chief's decision (2026-10-29): leave it, so `SourceBuildingViewer.tsx` does not change again and expire R-01 and R-02; it is fixed
  the next time that file has to change. It is a remaining item in the wording below.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS, 6 walks, 126 checks, 24 captures, 6 PNG exports (`browser/r14-current-green.json`, `browser/green.log`). Captures and all
six exports read again. The authored design's export now reads "Courtyard studio / demonstration", "Authored design / designed in X-Ray,
no source drawing / approximate, not measured from a PDF / not for construction" and "Model revision: <scene SHA-256>" (see the footer fix
above).

## Citation for a tick

Code commit `1d8b7ab31`. Code: `src/studio/orbitKeyboard.ts`; `src/studio/SourceModelViewer.tsx`; `src/studio/SourceBuildingViewer.tsx`; `src/studio/architect/Architect3D.tsx`;
`src/studio/modelExportFooter.ts`; `src/studio/orbitKeyboard.test.ts`; `src/studio/modelViewSnapshot.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-14/README.md`.

## Proposed register wording (R-14)

partial (my recommendation: the row title includes video export, which does not exist). "On the plan trace, the authored design in the 3D
viewer and the Design 3D view, at desktop 1280x800 and tablet 834x1112, the canvas is reached with Tab and driven with the keyboard (pan,
orbit, zoom, fit, Plan, Fly), and each view exports a PNG of the canvas that is decoded and compared with what the canvas shows; a designed
model's PNG says it was designed with no source drawing and names its model revision. Re-run at 1d8b7ab31:
proof/growth/2026-10-29-review3d-R-14/README.md. Remaining: no video export; the AI render download and screen readers are not walked; a
designed model's PNG still downloads as '<name>-reconstruction.png'."
