# SC-04c — Takeoff source-region navigation

**Status:** implementation in progress; live browser acceptance remains open.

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

## Remaining acceptance and A–Z status

The live page-to-region interaction and screenshot-backed UI inspection are not proven. The current Work settings returned “Local browser use is disabled in Work settings.” I did not try another browser-control path. Therefore **T-10 remains partial and unchecked**, and this is an implementation checkpoint rather than a completed requirement. Browser verification must demonstrate the correct page, selected region, and current revision for every supported entity type, with zero browser errors and a responsive layout.

All tests use generated synthetic source identities. No customer file, customer screenshot, or derived customer model was used. No engineering, structural, code-compliance, deployment, or native-build approval is claimed.

## Exact changed source paths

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

Checkpoint: `takeoff-source-region-links` (Codex selected under Daniel’s updated naming rule). Jev approved the exact partial-progress package on 2026-10-19; all four review criteria approved. Local receipt: `C:/Users/danie/.codex/reviews/xray-t10-source-region-progress-20261019-r1.receipt.json`; request SHA-256 `9b48db7b74bdf3baa0f6f3af13e2915165423d6e746f5ba63cffa8158332f042`. This approval covers only the bounded implementation-progress claim; visual acceptance remains open.
