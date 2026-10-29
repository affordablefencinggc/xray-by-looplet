# D-01 re-proof after the DocumentPreview change (2026-10-29, w-plan)

Row: **D-01 Multi-file and multi-page import**

Why: `feature/plan-ruffles-p20` changes a file this row lists since its last re-proof at `d0a5cdab`: src/studio/DocumentPreview.tsx (`87ddeac0`: a page's blob: URL is revoked only once no image is still loading it, through `src/studio/blobUrlRelease.ts`; the T-09 net::ERR_FILE_NOT_FOUND, see `proof/growth/2026-10-29-plan-ruffles-p20/README.md`).

Result: **PASS** at desktop 1280x800 and tablet 834x1112, 0 browser errors.

## What was run

- Code commit `87ddeac0` on `feature/plan-ruffles-p20` (from integration `bdf0a98c`); the tree at the run was commit `37123147`, which adds only this harness copy; the evidence records no source change. Clone `C:\repos\xray-engine-w-plan`. Nothing installed. Own vite dev server on 127.0.0.1:8139, started through `scripts/with-app-env.mjs`; installed Chrome, headless; real pointer and keyboard input. The harness process's TEMP pointed at a scratch folder outside the repository, deleted afterwards (this harness does not delete its Chrome profiles).
- Harness: `browser/d01-multipage-import.mjs`, copied unchanged from proof/growth/2026-10-29-wave9-reprove-D-01/browser (commit `37123147`); it reads its fixtures from proof/growth/2026-10-22-d01-multipage-import.
- Command: `node proof/growth/2026-10-29-ruffles-p20-reprove-D-01/browser/d01-multipage-import.mjs http://127.0.0.1:8139/`; exit 0, first attempt; log `browser/d01-multipage-import.log`; evidence `browser/d01-multipage-import.json`.

## Results and hand checks

Hand check: A3 1191 x 842 pt = 1.4145; A4 595/842 = 0.7067; A1 2384/1684 = 1.4157; A4 with /Rotate 90 shown 842/595 = 1.4151; second file A3 1.4145 and Letter 612/792 = 0.7727. Both sizes: all four pages of the mixed file and both pages of the second file render at those aspects, the red corner marker is red on every page and sits top right on the rotated page, and the same holds after a reload and after switching back from the second file; 0 browser errors.

Against the previous evidence (`proof/growth/2026-10-29-wave9-reprove-D-01`): no difference once ids, times and hashes are set aside.

## Captures

56 captures in `runs/`; opened: desktop 01-mixed-p2 (page 2 of 4, A4 portrait, red marker top left) and tablet 04-switched-back-p4 (page 4, A4 with /Rotate 90 shown landscape, page rotation 90 degrees, red marker top right, after switching back from the second file).

## Proposed register text (append to the row)

Code commit `87ddeac0`. Code: `src/studio/documents.ts`; `src/studio/store.ts`; `src/studio/DocumentPreview.tsx`; `src/studio/documentViewport.ts`; `src/studio/ProjectPlanSwitcher.tsx`. Re-proof: `proof/growth/2026-10-29-ruffles-p20-reprove-D-01/README.md`.

## Limits

As in the row. Headless Chrome on a development server. No production, native, hardware or customer-data claim. Jev review pending; not an approval.
