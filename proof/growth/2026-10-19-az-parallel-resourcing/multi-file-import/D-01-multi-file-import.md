# D-01 multi-file import implementation evidence

Date: 2026-10-19
Scope: plan intake and its focused synthetic tests. No customer source files were used.

## Acceptance boundary

The current catalogue row says: **“PDFs with different page sizes preserve every original page.”** D-01 was `not-assessed` before this slice. No catalogue, checklist, or status checkbox was edited here.

## Implemented in this slice

- The Open plans control opens one multi-select source picker and keeps the selected order.
- Every selected file is inspected before the UI calls the project store. Per-file validation failures are collected together; an invalid batch yields no candidates for storage. Empty/cancelled selection yields no store call.
- The engine enforces the same 20-file and 250 MiB selection bounds as the shared storage contract before reading the batch into memory.
- Valid sources are sent to `importPlans(ImportedPlan[])` once. The store action owns the all-or-nothing project and source-byte transaction.
- Before dispatch, Studio checks that the active project did not change and that recovery has not become blocked.
- PDF page counts and source bytes are retained as imported; the synthetic fixture includes portrait and landscape `/MediaBox` values and checks byte-for-byte identity.

## Verification

- `node --experimental-strip-types --test src/studio/engine.batch.test.ts` — **4/4 passed**. Output: [engine-batch-test.log](engine-batch-test.log).
- `node --experimental-strip-types --test src/studio/documents.test.ts` — **34/34 passed**, including atomic batch storage, all-at-once document registration, conflict rollback, duplicate/count rejection, and stale-batch protection. Output: [documents-store-batch-test.log](documents-store-batch-test.log).
- `npm run typecheck` — **currently fails on three cross-lane pricing diagnostics**, none in this slice: `src/studio/pricing/bomPricing.ts` lines 99 and 110, and `src/studio/pricing/PriceBookPanel.tsx` line 260. Exact output: [typecheck-current.log](typecheck-current.log). The E-05 lane is handling these; rerun typecheck after it stabilizes.
- Browser picker and rendered-page UI acceptance were not run. D-01 remains open until the complete app flow is exercised with synthetic PDFs of differing page sizes.

## Remaining verification boundary

`pickAndImportPlans` uses the webview's native HTML `<input multiple>` picker. The existing single-file Tauri command remains untouched; multi-select behavior in the packaged Tauri desktop app has not been verified. Do not promote D-01 from this evidence alone.
