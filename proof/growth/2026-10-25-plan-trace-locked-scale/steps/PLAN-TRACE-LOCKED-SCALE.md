# A PDF plan builds the 3D model from the scale you lock in Takeoff

Not a register row. This is a defect fix on Daniel's request (25 Oct 2026): his own PDF plan showed
"No source-linked model to show - Set and verify the scale in Takeoff ... Nothing is guessed" even after the scale was set.

## Cause

`engine/python/xray/plan_trace_protocol.py` only used a scale the X-Ray engine detected and verified in the PDF itself. The browser
request (`src/lib/planTrace.server.ts`, strict schema) carried only `pdfBase64`, `sha256`, `name` and `page`. So a scale locked in
Takeoff never reached the tracer, and a plan the engine could not scale was refused with "Page N has no verified drawing scale; the 3D
model was not guessed". Diagnosis first written by the Chrome-walk chat in
`proof/growth/2026-10-24-chrome-checklist/R-08-plan-trace-422.md`.

## What changed

- `src/studio/planTraceGate.ts` `lockedTraceScales`: reads the calibrations locked in Takeoff. Only a locked scale in source-page
  coordinates counts (one unit is one PDF point, so metres per unit times 1000 is millimetres per point). Unlocked, legacy-coordinate,
  out-of-range or duplicate-page scales are never sent.
- `src/studio/planTrace.ts` and `src/studio/LiveWireframeViewer.tsx`: the request carries `scales: [{ page, mmPerPt, value }]` when any exist.
- `src/lib/planTrace.server.ts`: the strict request schema accepts that field (page 1-100, 0.01 to 5000 mm per point, at most 100).
- `engine/python/xray/plan_trace_protocol.py`: validates the field strictly, then fills pages the engine could not verify with the
  locked scale (source `takeoff-locked`, verified true). **The engine's own verified scale still wins where it has one**, and a page
  with neither is still refused. Nothing is guessed.
- `engine/python/xray/plan_trace.py` and `src/studio/LiveWireframeViewer.tsx`: the scene says the scale was locked by the person in
  Takeoff, not verified by the engine. Before this the notice would have said the engine verified it, which would be false.

Code commits: `4968eb1f` (tracer, schema, request, tests), then the notice wording commit that follows it on branch
`feature/plan-trace-locked-scale`.

## Proof

- Python: `tests/python-plan-trace-tests.log`, 78 tests pass, including 5 new in `LockedScaleTests` (locked scale lets an unverified page trace;
  automatic discovery uses it; the engine's scale wins; a page with neither is still refused; unusable scales are rejected).
  With the fix removed, 4 of the new tests fail.
- TypeScript: `tests/ts-plan-trace-tests.log`, 12 tests pass (gate helper, request body, request schema). With the three source changes
  removed, 3 fail. `npx tsc --noEmit` is clean. The full src suite passes (450 tests, 0 failures).
- Browser, end to end, desktop 1280x800 and tablet 834x1112, real pointer events:
  `browser/locked-scale.json` (green) and `runs/`. The fixture `fixture/Synthetic-Unscaled-Plan.pdf` (made by `fixture/make-fixture.mjs`,
  synthetic, wall bands and a 10 m scale bar, no printed scale). Two clicks on the bar and Lock scale in Takeoff, then Visualise: the request
  carries 25 mm per point, the tracer answers 200, the model has 8 wall runs, 3 openings and 12 objects, and the notice says the scale was
  locked by you in Takeoff. Captures inspected: `runs/desktop-1280x800/02-visualise-3d-model.png`,
  `runs/desktop-1280x800/03-how-this-model-was-generated.png`, `runs/tablet-834x1112/02-visualise-3d-model.png`.
- Red run: the same journey against a server without the fix (`browser/locked-scale-red.json`, `runs-red/`) fails, the request carries no
  scale and the tracer answers "Page 1 has no verified drawing scale; the 3D model was not guessed."

## Limits (what this does not do)

- It makes the locked scale reach the tracer. It does not make every PDF traceable: a plan with no wall bands or with unusual drawing
  conventions still ends in "No calibrated plan sheet produced traceable wall geometry" and the 2D source stays available. Daniel's own
  PDF was not used in this proof (no customer drawings in the repository); it needs to be tried by him.
- The scale is only as right as the two points picked and the distance typed.
- On this synthetic plan the wall framing step reports "No wall in this trace could be framed"; that is separate from the 3D model and not changed here.
- Local development host only, as before: the tracer needs the local Python engine.
- No Jev review, no production or native claim.
