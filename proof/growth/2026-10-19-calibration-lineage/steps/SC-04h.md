# SC-04h — Per-sheet calibration and drawing revision lineage

Date: 2026-10-19
Checkpoint: `calibration-revision-lineage-gate`

## Result

Measure now shows the active drawing's registered title, drawing number, revision, source hash prefix, selected calibration method, and whether the calibration matches the active source. Takeoff rows show the same drawing and calibration lineage for their sheet. An active drawing that is superseded, unconfirmed, hash-mismatched, or ambiguously registered pauses calibration locking, measurement, sketching, and source-linked quantities. An unresolved scale conflict has an explicit blocking message.

The guard is shared by run/sketch/gate totals and source-area measurements, so an existing saved quantity is not presented as current after a revision conflict. It does not infer a revision from a filename or date.

## Verification

- Focused calibration, measurement, takeoff, area, and Takeoff-view tests: **122 passed, 0 failed, 0 skipped**.
- Full source suite: **2,429 passed, 0 failed, 0 skipped** across 7 batches; `npm run test:src` exited 0. Log and exit code are in [`checks-r1`](../checks-r1/).
- `npm run typecheck` exited 0; log and exit code are in [`checks-r1`](../checks-r1/).
- `npm run build:dev` exited 0; the wrapped Vite bundling log is in [`checks-r3`](../checks-r3/). The regular `npm run build` also runs `db:migrate`; this slice did not apply database migrations. A production deployment build was not independently verified.
- Synthetic raw-CDP browser run `calibration-lineage-r6`: **13/13 operations passed**, zero browser errors, zero cleanup errors. Desktop 1280 × 800 and phone 390 × 844; the mobile document had no horizontal overflow.
- Inspected captures: [desktop](../browser-r6/superseded-issue-desktop.png) and [phone](../browser-r6/superseded-issue-mobile.png). The screenshots show revision A marked not current, its matching scale evidence, and the pause message.

## Limits and checklist status

The browser fixture uses a synthetic project with revision A active and revision B explicitly current. It contains drawing metadata only; the source plan bytes are absent, so this is a UI lineage proof rather than a live drawing-import journey. The focused tests prove fail-closed quantity and calibration behavior. Broader per-sheet lineage coverage across every application surface and the production build remain open. No Professional A–Z row was checked; AF-01 remains open.

No customer plan or customer-derived geometry was used.
