# T-09 re-run on the B-02 branch (2026-10-29, w-lifecycle)

Row: **T-09 Revision quantity comparison** (verified, ticked).

Why: `node scripts/proof-expiry.mjs --register` marked T-09 expired on `feature/lifecycle-save-status` because this branch changed a file the row lists (`src/studio/Studio.tsx`: the save chip now reads the module save status; B-02, `eb345d88`). A branch that expires a ticked row carries its re-run.

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `d03bef03` (branch `feature/lifecycle-save-status`, from integration `0c23bdb0`); the evidence records no source change in the tree. Own dev server on 127.0.0.1:8126 started through `scripts/with-app-env.mjs`; `@pdf-lib/fontkit` installed without saving, as the chief relayed. Installed Chrome, headless, fresh profile per run, real pointer and keyboard input.
- Harness: a copy of `proof/growth/2026-10-29-wave9-reprove-T-09`'s harness; change: none (the fixture folder is copied beside it, as the harness reads it from its own package).
- Command: `OUT=proof/growth/2026-10-29-b02-reprove-T-09/runs/<size> VW=<width> VH=<height> BASE=http://127.0.0.1:8126/ node proof/growth/2026-10-29-b02-reprove-T-09/browser/browser-check.mjs, once per size`; exit 0. Evidence: runs/<size>/browser-results.json; log runs/<size>/run.log.

## Results and hand checks

Both sizes, 28 of 28 assertions, 0 console and page errors. The table reads exactly: Boundary fence 10 -> 12 m (+2), New divider 0 -> 3 m (added), Removed return 4 -> 0 m (removed), Unchanged run 5 -> 5 m, Yard area 20 -> 24 m2 (+4), Yard perimeter 18 -> 20 m (+2), New fixtures 0 -> 2 ea, Removed fixtures 3 -> 0 ea, Unchanged fixtures 2 -> 2 ea; hand-checked against the fixture as in the previous re-proof. Both issues are named with their SHA-256.

## Captures

All 12 captures opened and read: the comparison table (revision-comparison, -top, -bottom, -full) and the prior issue opened in Measure, at both sizes.

## Proposed register text (append to the T-09 row; the chief re-pins)

Re-run 2026-10-29 on `feature/lifecycle-save-status` (w-lifecycle) after B-02 changed `src/studio/Studio.tsx`: PASS in headless Chrome at desktop 1280x800 and tablet 834x1112 with real pointer and keyboard events, zero browser errors, all 12 captures opened. Code commit `d03bef03`. Code: `src/studio/SourceDrawingRegister.tsx`; `src/studio/Studio.tsx`; `src/studio/documentContract.ts`; `src/studio/documents.ts`; `src/studio/domain.ts`; `src/studio/sourceDrawingRegisterModel.ts`; `src/studio/sourceDrawingRegister.css`; `src/studio/revisionQuantityComparison.ts`; `src/studio/revisionTakeoffEvidence.ts`; `src/studio/sourceDrawingRevisionStatus.ts`; `src/studio/takeoffItems.ts`; `src/studio/takeoffOverlapReview.ts`; `src/studio/revisionQuantityComparison.test.ts`. Re-proof: `proof/growth/2026-10-29-b02-reprove-T-09/README.md`.

## Limits

Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
