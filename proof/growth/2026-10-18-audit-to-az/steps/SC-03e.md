# SC-03e — Project supporting-document register

**Status:** implementation verified for this scoped slice; parent SC-03 remains open.
**Branch:** `codex/automatic-live-plan-trace-20261017`.
**Checkpoint:** `supporting-documents-project-register`.

## User-visible change

The Project dialog now includes a collapsed-by-default Supporting documents section. An operator can register an imported, hash-verified source as a survey, geotechnical/engineering report, services plan, approval, specification, schedule, or other record; set its project or drawing scope; and explicitly link a drawing-scoped record to the exact registered drawing issue and hash. The operator can create required-document checks and explicitly link evidence. Status stays `Needs review` until the source is reviewed and confirmed current; older evidence remains visibly marked as an operator assessment. Matching labels or document types alone do not create evidence links.

The schema validates source membership and hash, drawing family and issue identity, scope, duplicate links, and explicit requirement-evidence compatibility. Store writes require the active project's current revision and refuse while persistence is stale or recovering. Backup/restore retains the register and its exact source bindings.

## Exact implementation files

- `src/studio/Studio.tsx`
- `src/studio/SupportingDocumentRegister.tsx`
- `src/studio/supportingDocumentRegister.css`
- `src/studio/domain.ts`
- `src/studio/supportingDocumentRegisterModel.ts`
- `src/studio/supportingDocumentRegisterModel.test.ts`
- `src/studio/supportingDocumentRegisterStore.test.ts`
- `src/studio/store.ts`
- `src/studio/projectBackup.test.ts`
- `scripts/src-test-files.json`

The browser scenario uses synthetic SVG plan/report bytes only:
`proof/growth/2026-10-18-audit-to-az/scenarios/sc-03e-supporting-documents.json`.

## Verification

- `node --experimental-strip-types --test src/studio/supportingDocumentRegisterModel.test.ts src/studio/supportingDocumentRegisterStore.test.ts src/studio/projectBackup.test.ts`: **27 passed, 0 failed**.
- `npm run typecheck`: **exit 0**.
- `git diff --check`: **exit 0** after implementation and records were added.
- Synthetic raw-CDP scenario: **56/56 operations passed**, zero browser errors, zero cleanup errors. It registers an exact plan issue and geotechnical source, demonstrates `Needs review` then explicit `Evidence linked`, opens a fresh Project B with zero Project A records, returns to Project A, reloads, and verifies its record and evidence remain bound to Project A.
- Desktop is 1280×800; tablet is 1024×768. Browser measurements report no dialog/register horizontal overflow and a 56px supporting-document disclosure target.
- Inspected screenshots: [register expanded](../evidence-sc-03e-supporting-documents-r5/desktop-supporting-documents-expanded.png), [evidence linked](../evidence-sc-03e-supporting-documents-r5/supporting-evidence-current.png), [Project B isolation](../evidence-sc-03e-supporting-documents-r5/project-b-has-no-project-a-support-records.png), [Project A after reload](../evidence-sc-03e-supporting-documents-r5/desktop-supporting-evidence-restored-after-reload.png), and [tablet view](../evidence-sc-03e-supporting-documents-r5/tablet-supporting-evidence.png). The report is [browser-results.json](../evidence-sc-03e-supporting-documents-r5/browser-results.json).

The broader `npm run test:src` command completed with **2,309 passed / 5 failed** across 2,314 tests. All five failures are existing walkthrough tests that read `public/models/fixture/source-building.json`, which is absent from the current branch and HEAD. The fixture was not restored or recreated. The focused tests for this slice and typecheck pass.

## Acceptance boundary

This register records operator-confirmed metadata and evidence relationships. It does not read document contents, determine regulatory compliance, automatically detect plan/code conflicts, or infer whether a document is current. No A–Z requirement was checked by this slice: the product-wide checklist remains **5 checked / 375** and parent SC-03 is still open. No production build, native build, deployment, or phone-specific verification is claimed.

## Commit record

The exact staged change and proof were submitted for Jev review before commit. The checkpoint name is `supporting-documents-project-register`; its SHA is recorded in the branch history and completion note.
