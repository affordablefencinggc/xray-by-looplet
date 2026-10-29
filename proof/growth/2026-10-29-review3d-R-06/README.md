# R-06 Roof and facade integrity: Caroline's gables and a defect found (w-services, 2026-10-29)

Acceptance: "Gables join roof slopes without floating faces or hidden duplicate surfaces."

Base: integration e36bd114, branch `feature/review3d-rows`.

## What was found

The bundled Caroline reconstruction (`public/models/caroline`, CC BY-SA 4.0 source by Jay Osborne / FreeFarmhouse) is the model in the app
with real gables. Its geometry integrity check, run in the app, reported 8 findings: same-facing duplicate faces in "Roof edge flashing". Each
pair of roof planes that shares a ridge or hip emitted its own flashing strip along that edge, so 4 strips were hidden duplicates of others
(e.g. main-roof-south-flashing-0 duplicated main-roof-north-flashing-2 along the ridge).

## Code (commit 5ca96b16c)

- `engine/python/xray/caroline_building.py`: flashing is emitted once per shared edge (an edge already flashed, keyed by its rounded end
  points, is skipped).
- `public/models/caroline/source-building.json`: regenerated with the same generator and inputs (`python -m xray.caroline_building
  ../fixtures/caroline-blueprints-renderings-2025-08-08.pdf --trace ../fixtures/caroline-source-trace.json`): 1176 objects and 15,219 faces
  (was 1180 and 15,227: 4 strips, 8 faces removed).
- Tests:
  - `engine/python/xray/test_caroline_building.py`: `test_roof_edge_flashing_is_not_doubled_on_shared_ridges_and_hips`;
    `tests/red-before-code-python.log` is its red run before the fix.
  - `src/studio/modelIntegrity.test.ts` (registered): every gable vertex above the wall plate lies in a main roof plane within 1 mm, and the
    whole bundled model scans with no floating faces or duplicate surfaces; `tests/red-before-code-ts.log` is its red run (the 8 findings).

## Runs

`browser/r06-caroline-gables.mjs`, headless Playwright Chromium (walk-lib), desktop 1280x800 and tablet 834x1112, dev server
127.0.0.1:8131: Caroline's own bundled `source.pdf` is opened, Prepared reconstruction chosen, the camera turned toward a gable end with a
pointer drag, and "Check mesh" pressed.

- Green: `browser/r06-green.json`, `browser/green.log`. Final re-run at aecf38d9b, clean tree: PASS at both sizes. 1176 parts drawn;
  "Checked 15,219 faces; skipped 0 degenerate or invalid faces. Tolerance: 0.001 m. No possible floating faces or duplicate surfaces were
  found in the checked faces." The face count equals the model file's.
- Expected red: the committed, unfixed model file put back in the working tree (restored afterwards). `browser/r06-red.json`:
  RED-AS-EXPECTED at both sizes with 8 findings on 15,227 faces; `runs-red/desktop-1280x800/03-check-mesh.png` lists the "Roof edge
  flashing" duplicates with "Isolate and highlight".
- Captures read: all six in `runs/` and the red captures. `01-caroline.png` shows the model, `02-caroline-gable-end.png` the model turned
  toward a gable end by the drag, and `03-check-mesh.png` the check's result beside it.

## Limits

- One bundled model (Caroline). The check is codex-b's bounded scan: same-facing coplanar triangles with matching corners and small detached
  groups; it does not find every partial overlap, alternate tessellation or reversed-winding duplicate.
- That the gables meet the roof planes is checked numerically (within 1 mm) in the unit test, not by eye; the capture shows the gable end.
- Not a structural, fabrication or compliance check.

## Re-run at the wave 12 merge (1d8b7ab31)

Run at code commit `1d8b7ab31`: wave 12 (`05937e5d9`) merged into `feature/review3d-rows` (`ac9ad8855`) plus the designed-model PNG footer fix; clean source tree, fresh dev
server 127.0.0.1:8131 started after the last branch change and warmed with two page loads. PASS at both sizes (`browser/r06-green.json`, `browser/green.log`): 1176 parts, "Checked 15,219 faces ... No possible floating
faces or duplicate surfaces were found". Captures read again.

## Citation for a tick

Code commit `1d8b7ab31`. Code: `engine/python/xray/caroline_building.py`; `engine/python/xray/test_caroline_building.py`; `public/models/caroline/source-building.json`;
`src/studio/modelIntegrity.ts`; `src/studio/ModelIntegrityControls.tsx`; `src/studio/modelIntegrity.test.ts`. Proof: `proof/growth/2026-10-29-review3d-R-06/README.md`.

## Proposed register wording (R-06)

partial, proposed for the chief's decision on verified. "The bundled Caroline reconstruction, the model with real gables: every gable vertex
above the wall plate lies in a main roof plane within 1 mm, and the in-app integrity check at desktop 1280x800 and tablet 834x1112 checks all
15,219 faces and finds no floating faces or duplicate surfaces. The check found 8 hidden duplicate flashing faces along shared ridges and hips,
fixed in the generator and the bundled model regenerated (commit 5ca96b16c); red with the old model. Code:
engine/python/xray/caroline_building.py, src/studio/modelIntegrity.ts. Proof: proof/growth/2026-10-29-review3d-R-06/README.md. Limits: one
model; the scan's bounded definitions of duplicate and floating."
