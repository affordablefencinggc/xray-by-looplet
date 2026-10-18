# SC-04c — Takeoff source-region navigation

**Status:** T-10 acceptance verified on 2026-10-19. Parent SC-04 remains open.

## Implemented

- Every source-bound takeoff measurement row can offer an **Open region** action for its exact sheet and selected geometry: run, gate, area, perimeter, sketch, or marker.
- Link resolution fails closed unless exactly one active source document belongs to the active project, the source is not a sample, the active bytes match its recorded SHA-256, and the entity ID/type/sheet and stored source identity agree.
- The click handler re-resolves the current project and measurement before changing selection or requesting focus. A stale or mismatched row is refused.
- The Measure canvas focuses the geometry region using the same page viewport transform used by the source drawing. The selected gate and manually drawn sketch are visibly highlighted, alongside existing run, area, and marker selection.
- Focus completion is reported only after the canvas applies a valid transform. The new UI does not expose a source filename or checksum, and navigation does not alter takeoff values.

## Executed checks

- Focused source link, takeoff, view, and viewport tests: **51/51 passed**.
- Full `npm run test:src`: **2,379/2,379 passed**, across six batches; exit code 0.
- `npm run typecheck`: exit code 0.
- `npm run build`: exit code 0; the build reports that `DATABASE_URL` is unset and skips the optional migration.
- `git diff --check`: exit code 0.

Logs: `proof/growth/2026-10-18-audit-to-az/evidence-sc-04c-source-region/`.

## Live browser acceptance and A–Z status

A fresh isolated browser project imported only a generated three-page PDF and exercised all six supported links: run, gate, area, perimeter, sketch and marker. Each click opened the expected page, selected the linked entity, produced a new `focused` result, displayed the current-revision status, and painted a visible orange geometry overlay. The runner sampled the source overlay canvas and found orange selection pixels in each case. The app reported zero browser errors. Desktop (1280×800) and tablet (1024×768) layouts showed no horizontal overflow.

The fixture explicitly created a fresh project with source-page-v1 geometry and calibrations. It did not reuse persisted project data or customer material. `T-10` is now **verified and checked**, bringing the A–Z to 7/375 checked. This closes only the exact source-link acceptance; `SC-04` remains open. `T-01` and `T-12` remain partial, and no engineering, structural, code-compliance, deployment, or native-build approval is claimed.

All tests use generated synthetic source identities. No customer file, customer screenshot, or derived customer model was used. No engineering, structural, code-compliance, deployment, or native-build approval is claimed.

## Existing implementation paths exercised by this acceptance

- `src/studio/takeoffSourceLink.ts`
- `src/studio/takeoffSourceLink.test.ts`
- `src/studio/TakeoffItemsPanel.tsx`
- `src/studio/TakeoffItemsView.tsx`
- `src/studio/TakeoffItemsView.test.ts`
- `src/studio/IsoCanvas.tsx`
- `src/studio/Studio.tsx`
- `src/studio/store.ts`
- `src/styles.css`
- `scripts/src-test-files.json`
- `PROFESSIONAL-A-Z-CHECKLIST.md`
- `proof/growth/2026-10-18-audit-to-az/LEDGER.md`
- `public/industry-coverage/catalogue.json`
- `public/industry-coverage/requirements.csv`
- `public/industry-coverage/index.html`

Checkpoint: `takeoff-source-region-links` (implementation, commit `ce370791`). Current acceptance evidence: [live browser report](../evidence-sc-04c-source-region-live-20261019/browser-results.json), [repeatable browser script](../evidence-sc-04c-source-region-live-20261019/live-navigation-check.mjs), [focused tests](../evidence-sc-04c-source-region-live-20261019/focused-tests.log), and inspected screenshots for [run](../evidence-sc-04c-source-region-live-20261019/focused-run-page-1.png), [gate](../evidence-sc-04c-source-region-live-20261019/focused-gate-page-2.png), [area](../evidence-sc-04c-source-region-live-20261019/focused-area-page-2.png), [perimeter](../evidence-sc-04c-source-region-live-20261019/focused-perimeter-page-2.png), [sketch](../evidence-sc-04c-source-region-live-20261019/focused-sketch-page-3.png), [marker](../evidence-sc-04c-source-region-live-20261019/focused-marker-page-3.png), and [tablet layout](../evidence-sc-04c-source-region-live-20261019/tablet-last-region.png). The earlier implementation tests, full source-suite, typecheck and build are recorded in [SC-04b](SC-04b.md) under `evidence-sc-04b/root-final-20261019/`.

This acceptance checkpoint closes only T-10. T-01's upload → rotate → calibrate → measure → reload journey and T-12's single reviewable distinction between manual, model and assistant quantity origins remain open. No engineering, compliance, production deployment, or native-build approval is claimed.
