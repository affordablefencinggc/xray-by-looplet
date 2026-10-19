# SC-01j — Reassess U-13 sample isolation evidence

**Status:** partial evidence refresh only. U-13 remains unchecked and assessed partial.

## Scope

Clarify which source-isolation guarantees have unit-test evidence, which source-bound model behavior has synthetic browser evidence, and what remains unproven. This does not implement onboarding, alter a project record, re-audit historical privacy cleanup, or inspect the current project drawing.

## Change

- Updated the U-13 assessment paragraph in `PROFESSIONAL-A-Z-CHECKLIST.md` with direct links to the live-trace source tests, the SC-04g synthetic browser proof, and this reassessment.
- Removed an unrelated framing-default statement from the U-13 paragraph.
- Left all A–Z checkboxes and reviewed states unchanged; U-13 remains partial.

## Verification

- `node --experimental-strip-types --test src/studio/liveWireframe.test.ts` — 7 tests, 7 passed, 0 failed, 0 skipped. The tests cover active-document selection, missing/foreign document wait state, PDF and 30 MiB/engine/byte-integrity gates, SHA-256 validation before sending, returned source/page identity, malformed results, and cancellation.
- `git diff --check` — exit 0.
- Existing synthetic browser evidence in [SC-04g](SC-04g.md) records 26/26 operations with no browser or cleanup errors for source-bound model selection and stale model-part associations. That evidence does not establish an onboarding flow or new-job isolation journey.
- No screenshot was captured for this textual reassessment; the cited SC-04g browser proof contains the previously captured synthetic desktop/tablet views.

## Limits

The source gates and tested model-link behavior reduce the risk of silently displaying a prepared model for a different active source, but do not establish end-to-end new-project onboarding or prove that every future app surface is isolated. This step did not inspect customer material and does not claim a fresh privacy scan. No A–Z checkbox was newly checked; U-13 and the parent audit campaign remain open.

Checkpoint: `u13-isolation-evidence-reassessment`.
