# SC-04b — Source-revision quantity integrity

**Status:** verified bounded sub-slice; parent SC-04 and the mapped A–Z requirements remain open.

## What changed

- Calibration candidates now bind to the active document SHA-256 as well as the document ID. A shared fail-closed check verifies the selected candidate, scale fields, sheet, source identity, and transformed two-point distance. Scale-only evidence has no point pair to attest to an affine transform, so it is accepted only with the canonical source-page identity transform.
- Run, gate, sketch, source-area, construction-run, and quantity-surveying results are withheld when the source revision, active bytes, calibration evidence, stored geometry, or exact entity type does not match. A cached scalar cannot become a verified quantity.
- Assistant takeoff actions bind their evidence to the active source revision. Failed structured tool payloads cannot leak numeric results into saved context. Markup lookup requires both entity ID and entity type, preventing cross-kind ID collisions.
- Sample geometry remains illustrative and excluded from verified totals.

## Verification

- Focused changed-surface suites: **166/166 passed** across 11 suites.
- `npm run typecheck`: exit 0.
- `npm run build`: exit 0; database migration was skipped because no `DATABASE_URL` is configured.
- `git diff --check`: exit 0.
- All 237 paths in `scripts/src-test-files.json` exist.
- Synthetic browser proof: HTTP 200, zero browser errors, no horizontal overflow at 1280×800 and 390×844. The register UI proof is in the separately committed SC-03d follow-up.

Proof: `proof/growth/2026-10-18-audit-to-az/evidence-sc-04b/root-final-20261019/` (`focused-tests.log`, `typecheck.log`, `build.log`, `diff-check.log`, `verification.json`). No customer plan, screenshot, or customer-derived model was used.

## Limits and A–Z status

T-01 remains partial: a newly uploaded non-sample drawing has not completed an inspected rotate → calibrate → measure → reload journey. T-10 remains partial: the exact quantity-to-page-region reopen link is not proven. T-12 remains partial: manual, model, and assistant provenance are not yet presented as one reviewable UI distinction. The three checklist rows were updated with the bounded progress but **no A–Z checkbox was ticked**. No structural, engineering, code-compliance, production deployment, or native-build approval is claimed.

## Exact changed source paths

- `PROFESSIONAL-A-Z-CHECKLIST.md`
- `scripts/src-test-files.json`
- `src/studio/Studio.tsx`
- `src/studio/TakeoffItemsPanel.tsx`
- `src/studio/TraceEditorPanel.tsx`
- `src/studio/WalkDoors.test.ts`
- `src/studio/areaCommit.test.ts`
- `src/studio/assistant/appTools.ts`
- `src/studio/assistant/contextCapture.test.ts`
- `src/studio/assistant/contextCapture.ts`
- `src/studio/assistant/takeoffTools.test.ts`
- `src/studio/assistant/takeoffTools.ts`
- `src/studio/assistant/toolReceipt.test.ts`
- `src/studio/assistant/toolReceipt.ts`
- `src/studio/assistant/workbenchTools.test.ts`
- `src/studio/assistant/workbenchTools.ts`
- `src/studio/bomCompiler.test.ts`
- `src/studio/bomCompiler.ts`
- `src/studio/cadViewScale.test.ts`
- `src/studio/calibration.ts`
- `src/studio/calibrationStore.test.ts`
- `src/studio/cleanWalkPlan.test.ts`
- `src/studio/construction/runQuantity.test.ts`
- `src/studio/construction/runQuantity.ts`
- `src/studio/countMarker.test.ts`
- `src/studio/domain.test.ts`
- `src/studio/domain.ts`
- `src/studio/industries/quantity-surveying/qsMeasuredGeometry.test.ts`
- `src/studio/industries/quantity-surveying/qsMeasuredGeometry.ts`
- `src/studio/precisionScope.test.ts`
- `src/studio/shapeTools.test.ts`
- `src/studio/sourceAreaChanges.test.ts`
- `src/studio/sourceAreaMeasurement.test.ts`
- `src/studio/sourceAreaMeasurement.ts`
- `src/studio/sourceAreaStore.test.ts`
- `src/studio/sourceWalkDoors.test.ts`
- `src/studio/store.ts`
- `src/studio/takeoffItems.test.ts`
- `src/studio/takeoffItems.ts`
- `src/studio/tracing.ts`
- `src/studio/tracingCanvas.test.ts`
- `src/studio/tracingStore.test.ts`
- `src/studio/undoSelection.test.ts`
- `src/studio/walkCollision.test.ts`
- `src/studio/walkStartPlacement.test.ts`
- `src/studio/MarkupQuantity.test.ts`
- `src/studio/MarkupQuantity.tsx`
- `src/studio/activePlanIdentity.test.ts`
- `src/studio/testFixtures/syntheticWalkBuilding.ts`
- `src/studio/testPlanRuntime.ts`

Checkpoint: `source-revision-quantity-integrity`.
Commit: `ce370791`.
