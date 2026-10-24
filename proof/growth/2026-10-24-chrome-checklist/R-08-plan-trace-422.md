# R-08: why Regenerate from current PDF returned HTTP 422 (read-only diagnosis)

Evidence only. No app code was changed.

## What happened

In the Chrome walk (R-08), Visualise > 3D viewer > "Regenerate from current PDF" on the synthetic three-sheet PDF
`proof/growth/2026-10-22-t03-sheet-set-totals/fixture/Synthetic-T03-Sheet-Set.pdf` showed HTTP 422 from `POST /api/plan-trace`.

## Cause

The 422 is the Python tracer refusing the file, passed through by `src/lib/planTrace.server.ts` (`runPlanTrace`, lines 165-179: a non-zero exit or an `error` field in the tracer's JSON becomes `AssistantServiceError(..., 422)`).

The tracer refuses because that PDF has no page scale the X-Ray engine can verify. `_verified_engine_scale` in `engine/python/xray/plan_trace.py` (line 1451) runs the engine and requires `scale.verified`, a positive `mmPerPt` and a `scale.value`; `engine/python/xray/plan_trace_protocol.py` line 246 turns that into the message. The T-03 fixture is a takeoff fixture whose scale is set by the person locking a printed scale bar in the app. The request sent to the server (`pdfBase64`, `sha256`, `name`, optional `page`; `requestSchema` is strict) carries no scale, so a scale locked in Takeoff never reaches the tracer. This is why the 3D viewer can say "Page 2 has no verified drawing scale" while sheet 2 is locked in Takeoff.

## Request and response, reproduced directly

Command (stdin is the same JSON the route sends; run from the repo root, nothing written there):

    PYTHONPATH=engine/python python -B -m xray.plan_trace_protocol < request.json

Request: `{"pdfBase64": <4432 base64 chars of the fixture>, "sha256": "ffe2cbc6482b69f56c23220261d7b708d828a32fbe4ae33eaffa4c311b38ec47", "name": "Synthetic-T03-Sheet-Set.pdf"}`
Response (exit 1): `{"error":"No page has a verified drawing scale, so a measured 3D plan cannot be produced yet."}`

With `"page": 2` added:
Response (exit 1): `{"error":"Page 2 has no verified drawing scale; the 3D model was not guessed."}`

Which becomes `HTTP 422 {"error": "<that text>"}` from the route.

## What this means

- It is the designed refusal ("the 3D model was not guessed"), not a crash. R-08 is blocked only because the checklist fixture is not a traceable plan.
- To walk R-08, use a PDF the engine can calibrate (a plan with a printed, machine-readable scale) such as the plan fixtures used by the trace proofs, then Record camera becomes available.
- Possible product question for Chief (not a finding I am asserting): the Takeoff-locked scale is not passed to the tracer, so a person who locked a scale still gets "no verified drawing scale" in 3D.
