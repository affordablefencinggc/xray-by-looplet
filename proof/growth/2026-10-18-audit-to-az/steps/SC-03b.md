# SC-03b — Project-scoped plan bytes and active-source isolation

Status: implementation, focused verification, and the targeted synthetic browser journey pass; Jev approved the exact reviewed snapshot on 2026-10-18. Daniel supplied checkpoint `project-plan-isolation`. This is a bounded SC-03 storage/runtime sub-slice, not completion of the drawing register, revision lineage, or all project-switch journeys.

## Change

- Upgrade the browser plan-content database to version 2. Preserve the legacy globally keyed `documents` store and create `projectDocuments`, keyed by `[projectId, documentId]`. New imports write only to the scoped store; repeated identical writes are idempotent and conflicting reuse within one project is rejected without replacing saved bytes.
- Require a project ID and expected document revision when loading plan bytes. Scoped rows are checked against that revision. A legacy row is promoted into the requested project only after its metadata and actual bytes match that project's exact revision; the legacy row is retained, and mismatches remain unavailable rather than being assigned to a project.
- Carry project identity through plan import, read, delete, backup inspection, restore preflight, backup creation and restore. The restore path no longer writes plan bytes around the scoped store.
- Bind active plan bytes and generated scene state to the current project/document/revision identity. Clear or reject stale active source/model state when the selected project or source changes.
- Keep backup target and current-project plan records in separate namespaces even when both projects reuse a document ID.

## Evidence

- [Focused test output](../evidence-sc-03b-project-scope/focused-tests.txt): 114 passed, 0 failed, 0 skipped across the scoped content store, backup/preflight, project archive, project-switch runtime identity, and dependent workspace suites.
- [TypeScript output](../evidence-sc-03b-project-scope/typecheck.txt): `npm run typecheck`, exit 0.
- `git diff --check` passed before staging. The changed source and focused tests are represented in the exact snapshot Jev approved on 2026-10-18.
- [Browser acceptance report](../evidence-sc-03b-project-scope/browser-acceptance.json): seven checks pass in a fresh isolated browser context using only synthetic SVG drawings. The real Project Library UI was used to create and switch projects, and the same document ID with distinct source hashes was verified in both project namespaces. Project B's source returned after reload; portable archive export, restore-impact review, restore, and sibling-project source retention passed. Browser console/page errors: 0. The inspected screenshots are `synthetic-project-a.png`, `synthetic-project-b-after-reload.png`, `synthetic-restore-review.png`, `synthetic-restore-complete.png`, and `synthetic-project-switch-final.png` in that evidence folder.
- [Full source-suite output](../evidence-sc-03b-project-scope/source-tests.txt): 2,300 passed and 5 failed out of 2,305. The failures are in `cleanWalkPlan.test.ts`, `walkCollision.test.ts`, `walkStartPlacement.test.ts`, `WalkDoors.test.ts`, and `sourceWalkDoors.test.ts`; each tries to read the absent `public/models/fixture/source-building.json` and fails with `ENOENT`. That fixture was not restored or recreated to make the suite green.

## Limits and follow-up

- The legacy store remains globally keyed and is intentionally preserved. A legacy row without a matching project revision is not promoted; this slice does not delete or guess ownership for orphaned legacy content.
- The browser run covers one isolated synthetic workflow in the current browser engine. It does not establish cross-browser/device behavior, competing-tab concurrency, or every import/project/archive/restore surface.
- The browser journey does not switch between two drawings inside the same project, so the UI path and scene clearing for that particular source-change transition are not directly demonstrated by this packet.
- The five full-suite fixture failures remain open. No customer drawing or project-derived fixture was introduced.
- Drawing-title extraction, typed related-document links, missing-document review, imported revision lineage/comparison, and remaining project-switch acceptance stay open under SC-03.
- This step does not mark overall SC-03 or the A–Z goal complete.

## Change set

Application and test changes plus this proof packet, browser harness/report/screenshots, the related A–Z evidence notes, `LEDGER.md`, and `walkthrough.md`. Unrelated untracked SC-02 interaction evidence remains outside this step and outside the staged snapshot.
