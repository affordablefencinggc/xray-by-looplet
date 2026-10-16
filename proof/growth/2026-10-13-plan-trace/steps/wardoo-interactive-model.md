# Wardoo interactive source reconstruction

## Requirement

Make Wardoo behave like the other source-linked house models in the existing 3D viewer. Its active source PDF must match the reconstruction before the model or its evidence can be shown. Parts should be selectable and the standard viewer controls should work.

## Result

Added a source-bound Wardoo model to the shared 3D viewer. The reconstruction is generated from a pinned drawing trace, matched against the exact Wardoo PDF SHA-256, and contains 334 individually selectable source-linked parts. It includes the floor layout, 25 wall runs, 12 openings, roof faces, room floors, and basic fixtures. The source panel follows the active PDF and offers the matching drawing pages.

The model catalog now recognizes Wardoo as an interactive reconstruction. The unknown-document outline fallback remains available for documents without a matching curated model.

## Changed paths for this step

- Created: engine/fixtures/wardoo-source-trace.json
- Created: engine/python/xray/wardoo_building.py
- Created: engine/python/xray/test_wardoo_building.py
- Created: public/models/wardoo/source-building.json
- Created: src/studio/liveWireframe.ts and src/studio/liveWireframe.test.ts
- Updated: src/studio/sourceBuilding.ts and src/studio/sourceBuilding.test.ts
- Updated: src/studio/sourceSheetTitles.ts
- Updated: src/studio/sourceBuilding.css
- Updated: src/studio/ComponentLocationMaps.tsx
- Updated: src/studio/SourceBuildingViewer.tsx to guard optional catalog source PDFs and render the matching active source.

SourceBuildingViewer.tsx also contains unrelated existing Cline work in this checkout; the branch was left uncommitted so those changes were not swept into a broad commit. The viewer uses the already-present LiveWireframeViewer.tsx integration.

## Evidence

- The live Wardoo tab displayed the solid, roof-on model in the same 3D viewer and control toolbar used by Caroline.
- Direct browser interaction verified orbit rotation, wireframe, roof visibility, wall cutaway, plan mode, reset, model-part selection, and the Orbit control's exit from plan mode.
- Selecting Window 1200 x 1510 mm showed 1510 mm evidence from page 6, Ground floor plan, of the active 14-sheet Wardoo PDF.
- Wardoo model asset check: HTTP 200, expected pinned source hash, 334 parts, 7 source-sheet references; Fast CDP scenario passed 5/5 operations with zero browser errors. See wardoo-catalog-asset-cdp-20261013T0245/browser-results.json.
- Targeted Wardoo Python checks: 5 passed.
- Source routing and catalog checks: 12 passed across liveWireframe.test.ts, sourceBuilding.test.ts, and sourceSheetTitles.test.ts.
- npm run typecheck passed.
- npm run build produced the Vercel output successfully; database migration was skipped because DATABASE_URL is not configured in this local checkout.
- Built-output browser smoke returned HTTP 200 at desktop (1280×800) and mobile (390×844), with visible page content, no horizontal overflow, and no console or page errors. Visual captures: wardoo-interactive-model/built-preview-desktop.png and wardoo-interactive-model/built-preview-desktop-mobile.png. Verdict: wardoo-interactive-model/built-preview-desktop.json.
- Wardoo model image: wardoo-interactive-model/wardoo-solid-model.png (SHA-256 F51343F3DD8356E486CBDC2AD7F8467286A0B010030D159862D3305E9B2A5FC4).

## Limits

This is a curated visual reconstruction from the floor plan, elevations, section, and roof plan. Roof and finish details are approximate. It is not a construction model, verified quantity model, or BIM-grade survey. Some opening finishes and exact component positions remain approximate. The UI labels these limits.

The interactive controls were verified in the live browser. The production build was checked for a clean desktop/mobile page render; the source-bound Wardoo model and controls were directly exercised in the live app rather than through the unrelated blank-project production profile.

## Branch

codex/takeover-wardoo-plan-trace

Changes remain uncommitted because this checkout contains unrelated Cline modifications alongside the Wardoo integration.
