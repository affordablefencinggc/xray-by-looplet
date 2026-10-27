# T7 row review: R-08(b) and R-07(b)

Date: 2026-10-27
Branch: feature/t7-recorded-views
Base: 532cc6a4

## Register acceptance

- R-08: a viewpoint snapshot retains camera, selection, model revision and annotation.
- R-07: export matches the saved camera and material settings.
- T7 scope from HANDOVER-89.md: workspace backup and restore carries recorded views; a recorded view can be exported as a PNG with its note.

Both rows are currently partial. This slice does not close the remaining R-08 source/model coverage or the R-07 lighting and AI-render boundaries.

## Existing behavior reviewed

- `src/studio/modelViewSnapshot.ts` writes one bounded record per project, drawing and source SHA-256 under `xray:model-view-record:v2:`. The record includes scene hash, camera, display options, selection and a normalized note.
- `RenderStudio.tsx` reads and restores the record. `SourceBuildingViewer.tsx` restores its camera and exports the current canvas as PNG with source and reconstruction notices.
- `projectBackup.ts` uses a strict explicit record schema. `projectBackupStorage.ts` reads an allowlist that omits model-view records, and `BACKUP_EXCLUSIONS` names camera views as excluded.
- `backupRestorePreflight.ts` and `workspaceRestorePlan.ts` do not inspect or plan writes for recorded-view keys. The journal therefore cannot preserve or replay them as part of a workspace restore.
- The existing PNG footer has no recorded-view note. The existing R-07 path restores the camera first, then exports the live Model canvas.
- `src/studio/persistence/adversarialStores.test.ts` already classifies the model-view record key family in its non-data prefixes; no new storage family is needed.

## Baseline execution

Command: `node --test --test-reporter=spec src/studio/modelViewSnapshot.test.ts src/studio/projectBackup.test.ts src/studio/backupRestorePreflight.test.ts src/studio/workspaceRestore.test.ts src/studio/persistence/adversarialStores.test.ts`

Result: 144 tests passed, 0 failed. Full output: `h0/baseline-before-changes.log`.

## Planned boundary

- Version the workspace package for a complete recorded-view list; continue reading and restoring existing v2 packages without inferring view deletion.
- Capture and validate records only for document identities in the backed-up project. Reject unreadable or mismatched records instead of silently omitting them.
- Show target view changes in the read-only restore impact review and stage exact per-drawing keys through the existing recovery journal and rollback path.
- After restoring a recorded camera in Model, include its note in the PNG footer only while the displayed scene, selection, display options and camera still match that record.
- Keep R-08 and R-07 partial for their separately named remaining limits. No geometry, calibration, takeoff or construction-readiness claim is added.

## Initial limits

- Source-linked component views and designed-model records retain their existing recordability boundaries.
- Only current project documents and their matching source hashes can be captured; unknown or orphaned keys are not swept from storage.
- Evidence will use synthetic fixtures and the bundled sample only. No customer drawing will be opened or captured.
