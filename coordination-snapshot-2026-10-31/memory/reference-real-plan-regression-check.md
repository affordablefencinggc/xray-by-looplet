---
name: reference-real-plan-regression-check
description: "How to check Daniel's own plan still builds after any plan-trace change (local only, never committed); found a 422 regression on 2026-10-25"
metadata:
  node_type: memory
  type: reference
  originSessionId: bc361688-47f6-4778-b8f3-d5d0329fd4be
  modified: 2026-10-25T08:21:16.894Z
---

Daniel's real plan is `C:\Users\danie\Documents\LOT 31 WARDOO STREET REV H.pdf` (14 sheets, plan on sheet 6, roof pitch note on sheet 7). It is a customer drawing: never commit it, its captures or its derived model; keep captures in the scratchpad and put only counts in notes.

**Check after any change to the plan-trace path** (`src/lib/planTrace.server.ts`, `engine/python/xray/plan_trace*.py`, `LiveWireframeViewer.tsx`, `src/studio/planTrace*.ts`): start `npx vite dev --host 127.0.0.1 --port 8083` from a clone, drive the app with Playwright (Open drawing, Visualise, Existing building visualisation) using that PDF, and read `section.live-wireframe[data-live-status]` and the status line. Expected: `automatic-approximate`, "Plan sheet 6 - 25 wall runs - 13 openings - 39 source-linked objects - 1:50 verified calibration - automatically selected from 10 calibrated sheets", framing 568 parts, about 8 seconds. Or run the Python directly: `PYTHONPATH=engine/python python -B -m xray.plan_trace_protocol` with `{pdfBase64, sha256, name}` on stdin (set `PYTHONIOENCODING=utf-8`).

**Why:** on 2026-10-25 the app showed "Python trace result does not match the active document and selected sheet" for this plan (HTTP 422) because the roof cites sheet 7 as its pitch evidence and the server check refused any object with a reference off the plan sheet. No synthetic fixture had a roof note on another sheet, so every proof stayed green; fixed at 15b6f83c with a two-sheet synthetic fixture (`proof/growth/2026-10-25-trace-roof-note-sheet/`).

**How to apply:** synthetic fixtures miss real-plan shapes; before claiming PDF to 3D works, run the real plan locally as well, and when a real-plan failure appears, add a synthetic fixture that reproduces it. See [[project-trace-framing-stage]].
