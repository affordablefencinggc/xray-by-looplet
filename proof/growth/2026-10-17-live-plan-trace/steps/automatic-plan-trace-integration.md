# Automatic plan trace integration — 2026-10-17

## Scope

Connected the existing deterministic Python plan tracer to the Model view for newly imported PDFs. The first sheet opens an automatic scan of pages with verified engine calibration; later sheet changes run the tracer for that selected page. The result is rendered in the interactive Three.js viewer with true box-edge wireframe as its initial display. The existing 2D source-line view and original-page comparison remain available.

The bridge accepts PDF bytes rather than filesystem paths, checks the source SHA-256, uses a short-lived server-owned temporary folder, bounds input/output/runtime, validates the returned `xray.source-building/v1` scene, and rejects uncalibrated pages. No AI call or quantity mutation is involved.

## Executed evidence

| Check | Result |
| --- | --- |
| `python -B -m unittest xray.test_plan_trace xray.test_plan_trace_protocol` | 67 tests passed |
| Focused Node tests for the new bridge, source model, source building, and 2D wireframe | 18/18 passed |
| `npm run typecheck` | Passed |
| ESLint on the nine changed TypeScript files | Passed, no warnings |
| `npm run build:dev` | Passed |
| Direct Python-protocol-to-TypeScript-scene integration using the available 14-page PDF | Automatically selected page 6 from 10 calibrated candidates; 10 traceable, 0 failed; 25 wall runs, 13 openings, 38 objects; engine scale 1:50 verified; SHA-256 matched; `parseSourceBuilding` accepted the result |
| Local dev server | Vite ready on port 8080 |

The integration run also reported 47 PDF objects/probes skipped for image coverage. This is a source-reader warning, not a reason to infer missing geometry.

## Evidence and limits

- Every traced object retains page and source-region references. The scene remains `automatic-approximate`; wall heights are presentation assumptions, opening heights are inferred, and the model never changes takeoff quantities.
- The tracer handles PDFs up to 30 MB and 100 pages, and automatically scores at most 20 pages with verified scale. It needs vector wall marks plus a verified page scale. Scanned-only pages, curved/diagonal walls, rooms, roofs, slabs, services and finishes are not reconstructed. If tracing fails, the 2D source-line view remains available.
- A visual browser inspection, desktop/mobile screenshots, and a different-document user run are pending. The local browser inspection was blocked by the active browser security policy; the dev server is running for the user’s planned document check. No visual-acceptance claim is made.
- No source-backed takeoff, quote input, construction-ready model, or photorealistic render is produced by this step.

## Files and diff

The complete text diff against the branch base, including newly created source files, is in [code.diff](code.diff). The generated Wardoo artifacts under the parent proof folder are pre-existing evidence and are not part of this implementation diff.
