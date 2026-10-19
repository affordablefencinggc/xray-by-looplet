# SC-03k — Assistant source-sheet revision and lock guard

**Status:** verified bounded sub-slice; parent SC-03 and AF-02 remain open
**Checkpoint:** `assistant-source-sheet-identity-lock`

## Requirement

Rename, archive, or recover a source sheet only when the assistant action still targets the exact project drawing and sheet-register state returned by its read. Assistant and Sheets-panel writes must serialize on the same source-specific lock. Refuse safely if the browser cannot provide that lock.

## Change

- `read_source_sheets` now returns the source import timestamp with its document ID, SHA-256, page count, and sheet lifecycle revision.
- `manage_source_sheet` requires all read-back identity/revision tokens. Its handler checks the identity before waiting and again under the source lifecycle's exclusive Web Lock. A stale drawing or lifecycle revision cannot be written.
- Sheet action validation independently checks the exact source identity and lifecycle revision before saving the shared sidecar.
- The tool fails closed without Web Locks and sends the sheet-change notification only after a successful guarded save.
- Added the previously omitted `workbenchTools.test.ts` to the source-test manifest.

## Verification

- Focused assistant/workbench tests: **41 passed, 0 failed, 0 skipped**.
- Full `npm run test:src`: **2,496 passed, 0 failed, 0 skipped** across seven batches.
- `npm run typecheck`, changed-file ESLint, `npm run build:dev`, assistant-context generated-file check, and `git diff --check`: exit 0.
- Exact executed outputs are retained under [`evidence-sc-03k-assistant-sheet-lock`](../evidence-sc-03k-assistant-sheet-lock/); the source changes are recorded in the checkpoint diff. The build completed with existing bundler advisory warnings about one dynamic import and large chunks.

## Limits

Tests use synthetic projects and a controlled Web Locks implementation; no live assistant provider, separate-browser/tab UI journey, customer document, professional review, or deployment was used. This closes only the assistant's source-sheet mutation path. AF-02 and parent SC-03 remain open, and no A–Z checkbox changed.
