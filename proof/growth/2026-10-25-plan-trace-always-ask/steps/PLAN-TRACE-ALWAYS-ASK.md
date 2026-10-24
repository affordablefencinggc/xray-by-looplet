# The app asks the 3D tracer once for every PDF

Not a register row. A defect fix on Daniel's priority (25 Oct 2026): PDF plans must produce the 3D model. It follows
`proof/growth/2026-10-25-plan-trace-locked-scale/` (a scale locked in Takeoff now reaches the tracer).

## Cause

`src/studio/planTraceGate.ts` only let the viewer ask the Python tracer when a scale was locked in Takeoff or the app itself had detected
a printed-scale candidate. The Python engine detects scales by its own methods, so a PDF whose scale only the engine can read never
built: the viewer said "Set and verify the scale in Takeoff" without ever asking. The Chrome-walk chat found it on
`engine/fixtures/residential-ruffles-seeka.pdf`; calling `python -m xray.plan_trace_protocol` directly builds that file with no scale
supplied. The gate existed because a refused request logged an HTTP 422 console error on every visit.

## What changed

- `engine/python/xray/plan_trace_protocol.py`: the two "no verified drawing scale" refusals raise `NeedsScaleError`, and the command line
  prints `{"error": ..., "code": "needs-scale"}` for exactly that case. Every other refusal is unchanged.
- `src/lib/planTrace.server.ts`: that coded refusal is answered with HTTP 200 and `{schema: "xray.plan-trace-needs-scale/v1", message}`.
  Every other failure is still an error status.
- `src/studio/planTrace.ts`: that answer becomes `PlanTraceNeedsScale`, carrying the same guidance text as before.
- `src/studio/LiveWireframeViewer.tsx`: the gate is gone; the trace runs again whenever the locked scales change. The no-model status
  line no longer tells the person to lock a scale when the real reason is something else (the Chrome walk found it saying "lock this
  sheet's scale" on a sheet whose scale was already locked).
- `src/studio/planTraceGate.ts`: `planTraceScaleBasis` is replaced by `noModelStatusLine`.

## Proof

- Python: `tests/python-plan-trace-tests.log`, 80 tests pass, including 2 new in `NeedsScaleAnswerTests`.
- TypeScript: `tests/ts-plan-trace-tests.log`, 12 tests pass (the needs-scale answer is an ordinary state; a real refusal is still an error;
  the status line). `npx tsc --noEmit` is clean. Full src suite 450 tests, 0 failures. With the Python change or the client change
  removed, the new tests fail.
- Browser, desktop 1280x800 and tablet 834x1112, real pointer events: `browser/always-ask.json` and `runs/`.
  - A: a PDF nobody has scaled (`Synthetic-T11-Room.pdf`): the tracer is asked, answers HTTP 200 needs-scale, zero console errors, the plain
    guidance is shown (`runs/desktop-1280x800/01-unscaled-pdf-guidance.png`, inspected).
  - B: `fixture/Synthetic-Printed-Scale-Plan.pdf` (synthetic walls plus a printed "SCALE 1:100 @ A3"; made by `fixture/make-fixture.mjs`),
    nothing locked: the request carries no locked scale, the model builds (8 wall runs, 3 openings, 12 objects, "1:100 verified
    calibration"), the notice says the engine verified the scale (`runs/desktop-1280x800/02-printed-scale-builds-without-locking.png` and
    `runs/tablet-834x1112/02-printed-scale-builds-without-locking.png`, inspected).
  - Red run against a build without this change (`browser/always-ask-red.json`): the tracer is never asked, so B shows no model.
- The older gate harness `proof/growth/2026-10-22-visualise-no-trace-before-scale/browser/visualise-gate.mjs` was updated for the new
  contract (answers must be ordinary 200s, not zero requests) and passes at both sizes; its note is `steps/VISUALISE-GATE.md`.

## Limits

- Each visit to Visualise on a new PDF now runs the local Python tracer once (a few seconds on a large PDF) even when nothing is scaled.
  The result is cached for that source and page.
- This only helps PDFs the engine can scale or that the person scales. A plan with no readable scale and no lock still needs a lock.
- It does not make every plan traceable; a drawing without wall geometry the tracer can read still ends in the honest geometry message.
- Local development host only, as before. Daniel's own PDF was not used in this proof (no customer drawings in the repository).
- No Jev review, no production or native claim.
