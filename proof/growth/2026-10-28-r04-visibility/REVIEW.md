# R-04 review baseline

Date: 2026-10-28
Branch: feature/review-visibility
Code tip reviewed: 42a23cb2

## Register wording

R-04 is partial. Acceptance: saved views reproduce selected object sets. The listed gap is that there is no visibility control by discipline or phase, so a saved view cannot reproduce a selected object set.

## Current behavior found

- `planTraceVisibility.ts` supplies Walls, Openings and Roof kind toggles. `SourceModelViewer.tsx` applies those toggles only to plan-trace models.
- The v3 `modelViewSnapshot.ts` record saves wireframe, roof, cutaway, explode, plan and level options. It has no general hidden-object or visibility-filter set.
- `SourceBuildingViewer.tsx` has category, roof and level display options, but no discipline or alteration-phase filters.
- `architect/Architect3D.tsx` displays lifecycle colors for authored elements. It has no visibility filters or saved view record.
- The source trace and prepared reconstruction schemas do not carry an alteration stage. The visibility UI must not infer one from drawing category, level, or evidence status.

## Baseline checks

Command: `node --experimental-strip-types --test src/studio/planTraceVisibility.test.ts src/studio/modelViewSnapshot.test.ts src/studio/traceRecord.test.ts`

Result: 35 tests passed, 0 failed.

## Assessment

The register gap is accurate. R-04 remains partial until visibility can be selected across the supported model viewers, a saved record reproduces the same visible object identities after reload, and both required viewport journeys are inspected. Models without assigned alteration-stage data must say that phase filtering is unavailable for that model.
