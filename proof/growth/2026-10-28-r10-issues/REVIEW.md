# R-10 review

Date: 2026-10-28
Branch: feature/review-issues

## Register acceptance

`PROFESSIONAL-A-Z-CHECKLIST.md` labels R-10 "Markups and threaded issues" as a gap, assessed 2026-09-10. Its acceptance sentence is: "Issue preserves author, status, due date and model references." The Topic 3 brief further requires the saved model revision and view, threaded comments, list/filter/sort, persistence through reload and project backup/restore, plus JSON and CSV export. Authors are typed names because the app has no account identity. Export must not be called BCF.

## Code review and baseline run

- No model markup or threaded issue module, issue collection, or model-viewer issue controls exist in this branch. Searches for markup and issue-specific fields found only unrelated quantity/building workflow records and BOM validation issues.
- The R-08 model snapshot preserves project, drawing hash, scene revision, selected object, camera/options, and one 300-character annotation. That annotation is a saved-view note, not an issue: it has no title, author, status, due date, thread, or issue list.
- `projectBackup.ts` uses a strict record schema. It includes `modelViews` but no issue or markup record. `workspaceRestorePlan.ts` has explicit allowlisted mutations for the existing modules and recorded views, with no issue mutation. Current issues therefore cannot be included in project backups or restore.
- `ProjectBackups.tsx` presents the existing saved records and package contents. No issue record is read by its backup port.
- There is no JSON/CSV issue export path or BCF implementation.
- Baseline execution: `node --experimental-strip-types --test src/studio/modelViewSnapshot.test.ts src/studio/projectBackup.test.ts src/studio/workspaceRestore.test.ts` passed 72 tests. These cover adjacent recorded-view persistence and backup/restore behavior; none implements or verifies R-10.

## Review result

R-10 remains a gap before implementation. Implement an explicitly project-scoped issue record containing title, typed author, status, due date, referenced object IDs, model revision, source saved-view identity, and ordered comments. Add validated storage, visible list/filter/sort controls, JSON and CSV exports, and include the records in project backup and restore. Keep the product wording explicit that author names are typed and that exported formats are JSON/CSV, not BCF.

## Boundaries

The branch has no account identity, so author attribution is a typed name rather than verified identity. The source record can refer only to model objects and revisions the viewer can identify. This review makes no claim about production, native, or hardware behavior.
