# B-03 project duplication and isolation

## Result

The project library now has a **Duplicate** action on the active project. It creates a fresh project ID and independent deep copy of the saved project record, preserves each drawing's document ID and SHA-256 within a new project-scoped source store, and assigns fresh IDs to copied evidence photos. A source change detected while preparing a copy aborts the switch. Failed copies remove only the new project's copied source assets; a committed project is retained if rehydration needs recovery.

## Acceptance proved

- Same-document projects have different project IDs while retaining the same source document ID and SHA-256.
- Nested project data, including site details, runs and photo metadata, is independently mutable in either copy.
- Copied photo IDs and linked run references are re-keyed; photo bytes are separately stored.
- Active-project save, switch, shelf and reload preserve separate edits in both directions.
- Returned plan bytes are isolated from storage. Removing the duplicate's same-ID plan or its evidence photo leaves the original project's bytes intact.
- All fixtures are synthetic SVG and PNG content. No customer drawing or file was read.

## Verification

- `node --experimental-strip-types --test src/studio/projectRegistry.test.ts` — **15 passed, 0 failed**. Full output: `project-registry.test.log`.
- `npm run typecheck` — **exit 0**. Output: `typecheck.log`.
- `npx eslint src/studio/projectRegistry.ts src/studio/ProjectLibrary.tsx src/studio/projectRegistry.test.ts` — **exit 0, no diagnostics**. Result: `eslint.log`.
- `git diff --check` on the three source paths — **passed**.

## Scope still open

This action duplicates the saved `FencingJob`, exact original drawings, and evidence photo originals. It does **not** clone separately stored module workspaces (for example, architect, BOM, inventory, recipes, materials, price books, industry drafts, or source-model view settings) or assistant conversations. The UI calls out this limit; B-03 must not be marked fully complete until the desired copy behavior for those records is handled and verified. Reference rates are global, and no global settings are rewritten.

Project duplication uses the common asset-store primitives committed in the preceding `project-asset-store-safety` checkpoint. No checklist, catalogue, or ledger state was changed.
