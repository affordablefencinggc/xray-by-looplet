# X-Ray studio: measuring & takeoff gap audit (Bluebeam / Revit comparison)

Audited 2026-10-15 against `xray-recovery` at `933c42c6` (+ `dc4d4ec8` engine port).
Method: two independent read-only code audits (file:line evidence, behaviour confirmed by opening
files) plus a runtime check in the running studio on `engine/fixtures/shed-manners-aline.pdf`.

Runtime-verified: PDF opens as 5 sheets; Takeoff > Measure tools are disabled until the scale is
locked; typing a printed scale of 100 and applying it locks the sheet ("1 unit = 0.035278 m",
identical to the engine's 35.278 mm/pt at 1:100); a two-click run then records ("Run 01 ·
sheet 1", Measurements 1). Everything else below is from code reading.

## What is already good (do not rebuild)

| Capability | Where |
|---|---|
| Per-sheet calibration: two-point known distance, printed ratio, lock/unlock, evidence + confidence | `calibration.ts`, `store.ts` (1049-1250), `CalibrationPanel.tsx`, `PrintedScaleAction.tsx` |
| Scale change refused while a sheet has measurements (no stale numbers) | `store.ts:656` `assertCalibrationCanChange` |
| Runs are polylines; gates deduct from a run (gross / deduction / net), re-derived on every edit | `tracing.ts`, `TraceEditorPanel.tsx` |
| Vertex edit, insert/remove vertex, split/merge runs | `IsoCanvas.tsx`, `store.ts` |
| Undo/redo (100 deep) for runs and gates | `store.ts:1797` |
| Roof area with pitch adjustment, room/roof classification | `sourceAreaMeasurement.ts`, `SourceAreaEditor.tsx` |
| BOM with waste/allowance trace, fencing stock-length purchase plan | `bomRules.ts`, `fencingStock.ts` |
| Exports: CSV (stock, quote lines, materials), PDF quote, JSON evidence pack, QS package | `quoteHandover.ts`, `quotePdf.ts`, `qsPackageExport.ts` |
| Sheet manager, saved views, discipline | `SheetManager.tsx`, `sheetBookmarks.ts` |

## Gaps, most valuable first

1. **DXF is the weakest input.** The studio draws DXF with a hand-rolled TS parser
   (`DocumentPreview.tsx:105-121`) that handles only LINE / LWPOLYLINE / POLYLINE. ARC, CIRCLE,
   INSERT (blocks), SPLINE, TEXT and DIMENSION are dropped silently; `$INSUNITS` is never read, so no
   scale is offered. A block-based drawing can render nearly blank. The engine's
   `viewpdf.py` (this branch) already renders every entity, states an exact scale and returns a
   handle -> page-box map, but nothing in the UI/host calls it.
2. **No named takeoff items.** Measurements are not linked to a reusable item (name, unit,
   colour), so there are no totals by item and sheet. `SourceTakeoffPanel` and the material
   register stock features are hard-wired to one fixture (`ALTITUDE_SHA`, `altitudeTakeoff.ts:5`).
3. **Tool set is thin.** `Tool = none | length | area | count | sketch`. No free-standing count
   marker ("count" is a gate on a run), no perimeter, rectangle, circle/arc, angle; volume is
   run x width x depth only (no area x depth); pitch applies to roof areas, not runs.
4. **Cutouts cannot be drawn.** Holes are modelled, measured, validated and draggable
   (`sourceAreaMeasurement.ts:122-144`, `IsoCanvas.tsx:1066`) but no UI creates one, so
   "N deductions" is always 0.
5. **Snapping on imported sheets** only sees the user's own vertices, never the drawing's
   linework (`documentViewport.ts snapSourcePoint`); `snapping.ts` midpoints use demo geometry.
   No ortho/polar (Shift is bound to pan).
6. **Editing/metadata.** Undo does not cover areas/annotation deletes and there is no Ctrl+Z;
   no multi-select or copy/paste; no colour/layer on markups; run rename missing; markups list
   has no sort/filter/totals.
7. **Engine quantities are not in the UI.** Nothing reads `result.quantities`; BOM confidence is a
   constant `single-source` (`bomRules.ts:432`, `job_bom.py:512`). Two pipelines (legacy
   `engine.run` with tiers + entity evidence for CLI/MCP; frozen `job-to-bom` for the UI) use
   incompatible evidence ids.
8. **Exports.** No XLSX write (only read of price books). Marked-up PDF with `/Measure`
   annotations exists in `markup_writer.py` but is CLI/MCP only. `crmBridge.ts` is dead code
   (`success:false`), with trade-by-array-index and `scaleM: 1`; there is no CRM push.
9. **Other.** No auto-count by symbol; revision overlay only for authored architect models;
   no page rotate; no find-in-sheet; IFC not in the plan picker; scans/images not accepted as plans;
   DWG only in the web path.

## Half-built / risky (verify before relying on)

- `store.ts:1047` `setScale` is a stub that only sets an error; `scaleM` is a legacy field still read
  by `IsoCanvas.tsx:899`.
- `ingestCalibrationCandidate` / `createScaleCalibrationCandidate` have no non-test caller; the only
  auto-detected scale is hard-coded to one SHA (`printedScale.ts:2`).
- Area/sketch values use raw canvas distance x `metresPerUnit` (`store.ts:1512,1521`) while runs use
  `measureCanvasDistanceM` with `calibration.transform`; they diverge if the transform is not
  identity (latent: UNSURE whether imported PDFs ever produce one).
- Area/sketch commits do not check for a simple polygon.
- Sheet organisation and saved views rely on `navigator.locks`.
- Pre-existing failing script tests (4): canonical inventory, proof HTTP route, read-only server,
  attachment structure. Unrelated to this audit.

## DXF view hookup: the seam

- Studio: the `kind === "dxf"` branch of `prepare()` in `DocumentPreview.tsx:218-221` could return a
  `SourcePage` with bounds `{0,0,widthPt,heightPt}` and reuse the PDF render branch (`:234-254`).
  `mmPerPt` seeds a `declared` calibration candidate using the `applyPrintedSheetScale` pattern
  (`store.ts:1053-1060`).
- Needs a way to get the view bytes + map: a dev-only localhost route like `api.source-geometry.ts`
  (web), and a typed command in the Rust host for desktop. The host deliberately disables the
  path-based takeoff (`lib.rs:1499`) and has Windows security tests, so a new command needs the
  same typed/bounded treatment as `job-to-bom`; it must not reuse the legacy path-based run.
- Evidence ids: nested INSERT chains (`a/b`) must resolve to the root handle; `-vN` mesh
  suffixes must be stripped (the map holds top-level handles only).
