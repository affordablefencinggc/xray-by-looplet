# SC-04a — Bind calibration and metric quantities to the active drawing

**Status:** verified bounded source/logic slice; parent SC-04 remains open.
**Branch:** `codex/automatic-live-plan-trace-20261017`
**Checkpoint:** `calibration-source-guard`, commit `5f551a30`.

## Requirement and change

An imported drawing's scale must not authorize measurements against a different active drawing. The store now validates candidate provenance when a candidate is ingested or manually upserted, when an operator resolves a persisted candidate, and when calibration is locked or metric geometry is committed. If a run, sketch, area or shape is tied to a candidate from another document, the app refuses the metric action and takeoff totals withhold the affected imported-source quantities. Quote-readiness blockers now include sheets with calibrated annotations and validate the active document's page bounds.

Sample-source handling is preserved. Calibration is bound here using the candidate provenance `documentId`; this patch does not add a source hash or explicit revision field to the calibration schema.

## Exact source diff

- [Store guards](../../../../src/studio/store.ts)
- [Readiness domain](../../../../src/studio/domain.ts)
- [Takeoff quantity authority](../../../../src/studio/takeoffItems.ts)
- [Store regression tests](../../../../src/studio/calibrationStore.test.ts)
- [Readiness regression tests](../../../../src/studio/domain.test.ts)
- [Takeoff regression tests](../../../../src/studio/takeoffItems.test.ts)

## Executed proof

- [Focused test output](../evidence-sc-04a/focused-tests.log): 109 tests, 109 passed, 0 failed, 0 skipped. The run includes source mismatch rejection for candidate ingestion, persisted candidate selection, metric drawing, quantity totals, annotation-sheet readiness, and page bounds. The persisted-selection test confirms the job and active calibration are unchanged after a foreign candidate is refused.
- [TypeScript output](../evidence-sc-04a/typecheck.log) and [exit code](../evidence-sc-04a/typecheck.exit-code.txt): 0.
- [Production build output](../evidence-sc-04a/build.stdout.log), [diagnostics](../evidence-sc-04a/build.stderr.log), [repeatable cap runner](../evidence-sc-04a/run-build-capped.ps1), and [CPU-cap record](../evidence-sc-04a/build.cpu-cap.json): exit 0 with the Windows Job Object hard cap set to 20% before releasing the build. The build reports the existing large-chunk warning and ineffective `GLTFLoader` dynamic-import warning; the database migration step skipped because `DATABASE_URL` is unset.
- The captured build/typecheck logs had only trailing spaces and an extra blank line at end of file; those formatting-only bytes were trimmed. Their substantive output and exit codes are preserved. The staged source/docs/evidence whitespace check passes; output and exit code are in [diff-check evidence](../evidence-sc-04a/diff-check.log) and [exit code](../evidence-sc-04a/diff-check.exit-code.txt).
- All test inputs used synthetic document identifiers. No customer source drawing, address, screenshot, or derived model was opened or added to this proof packet.
- Jev approved the exact staged snapshot for accuracy, coverage, actionability and evidence. Review model: `jev-1.13.0`; UTC: `2026-10-18T14:42:17.465849+00:00`; request SHA-256: `d91bbf67b52dc3d0723b46889780a2ee6cc70e0dab22e1a452d35e32d4eeb64f`. The request and receipt are stored locally at `C:/Users/danie/.codex/reviews/xray-calibration-source-guard-20261019-r2.request.json` and `C:/Users/danie/.codex/reviews/xray-calibration-source-guard-20261019-r2.receipt.json`.

## Boundaries and open work

- The calibration record still does not carry a source hash or explicit revision ID. This proof demonstrates matching/mismatching `documentId` behavior only; it does not independently prove those IDs are immutable for exact file revisions.
- T-01's rotated-PDF scale → measurement → reload journey remains open, as does UI display of the bound source revision.
- The remainder of SC-04 (fragment reconciliation, trade classification, full quantity provenance and evidence exports) remains pending. No A–Z checkbox or assessment was changed by this slice.
- No browser screenshot is applicable to these store/domain quantity-authority checks. No native build, deployment, production install, or engineering sign-off is claimed.
