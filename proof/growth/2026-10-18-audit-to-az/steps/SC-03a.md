# SC-03a — Conflict-safe plan-content persistence

Status: implementation and local checks pass; Jev approved the source and evidence proposal, and Daniel supplied checkpoint `plan-store-integrity`. This is a bounded storage-integrity sub-slice under SC-03, not completion of the drawing register, revisions, or project-isolated storage.

## Change

- Parse the complete document revision before writing source bytes, then enforce imported-plan rules: supported source kind, non-sample source, required hash and page count, DXF-only CAD sheet metadata, filename extension and source signature matching the declared kind, actual page count matching its PDF page tree (one logical page for non-PDF formats), and a 5,000-page limit.
- Snapshot revision metadata and source bytes before asynchronous hashing so the stored bytes are the bytes that were checked; register the validated revision snapshot in the job as well.
- Verify source bytes against SHA-256 before storage.
- Make plan-content persistence insert-only: exact repeats are idempotent; conflicting reuse of a document ID fails while preserving the original.
- Enforce kind/MIME pairs at the content-store read/write boundary and against the canonical revision during source loading.
- Keep lookup and conditional insertion in one IndexedDB read/write transaction; stale workbench state is checked after hashing and the IDB lookup, immediately before the conditional add.
- Enforce the same 5,000-page cap when validating imported project backups. Restore parses and validates the full backup before its asset-writing loop, so a backup cannot bypass the storage limit.

## Evidence

- [Focused test output](../evidence-sc-03-document-store/focused-tests.txt): 54 passed, 0 failed, 0 skipped across document inspection, workspace identity, evidence-store, and project-backup tests. Coverage includes conflicting-ID preservation, tampered and concurrently mutated byte buffers, revision snapshot use during import, stale workbench rejection after the final hash, filename/signature/MIME consistency, exact and over-limit PDF page counts, forged page-count rejection, invalid revisions with no stored bytes, valid DXF CAD-view metadata, write-time MIME rejection, canonical load-time MIME rejection, and a synthetic 5,001-page PDF rejected by the restore port before IndexedDB is opened. `EXIT_CODE=0` is recorded in the output. An initial backup regression fixture was rejected earlier because it retained an outdated archived-workspace source hash; the fixture was corrected to match the inspected source identity, then the intended page-cap assertion passed.
- [TypeScript output](../evidence-sc-03-document-store/typecheck.txt): `npm run typecheck`, exit 0.
- `git diff --check` and `git diff --cached --check` passed.
- The exact-content Jev approval is retained in `C:\Users\danie\.codex\reviews\xray-sc03a-plan-persistence-20261018-r1.receipt.json`; the refreshed review covers this final ledger/status text as well as the staged source and evidence.

## Limits

- Tests use an isolated sequential IndexedDB test double. They do not establish cross-browser, multi-device, deployment, or competing-transaction behavior.
- If the workbench becomes stale after the IndexedDB transaction has committed but before the final state publication, an unreferenced content record can remain. It is not attached to the changed job; safely reclaiming globally keyed records needs a separate ownership/namespace policy.
- The browser content store remains globally keyed by document ID, not by a project/document composite key. This change rejects conflicting reuse and protects canonical loads; it does not create strict project-level namespaces or prove every project-switch UI path.
- Drawing-title extraction, typed related-document links, missing-document review, and imported revision lineage/comparison remain open SC-03 work.
- The restore-port regression asserts an invalid backup is rejected before IndexedDB is opened; it does not separately count `add` calls inside a fake IndexedDB transaction.
- No customer drawing or project-derived content was used.
