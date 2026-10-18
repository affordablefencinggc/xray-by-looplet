# SC-03c — Project drawing register and explicit revision lineage

Status: implementation verified for this bounded source-register slice. The remaining SC-03 work and broader document, comparison, and missing-evidence requirements stay open.

## Scope

- Add an optional project-owned drawing register that remains inside the existing project record, so current save, backup, archive, and restore paths carry it without a separate storage namespace.
- Let an operator explicitly register an imported source, enter its drawing identity, link another existing source as a revision, confirm its printed metadata, and select the current issue.
- Bind every registered item to a non-sample document ID and its exact imported SHA-256. Do not infer identity, revision order, supersession, or current status from file names, import times, labels, or hashes.
- Keep legacy jobs without a register readable and show their imported sources as unregistered.

## Mapping and limits

This slice is related to audit findings AF-05 (manual drawing classification) and AF-06 (explicit revision lineage), and the existing project/source identity boundary in AF-02. It does not implement title-block OCR, revision comparison/overlays, typed plan/report references, completeness policy, or automatic latest-issue selection. Only D-09's stated acceptance is verified here; no other A–Z state is changed, and this does not close broader SC-03 work.

## Acceptance evidence

Completed with synthetic source records only. Evidence:

- `register-tests-20261018.log`: 7 source-register and store-guard tests pass, covering legacy records, exact imported hashes, explicit and invalid lineage, status review, repeated IDs across projects, and stale/untrusted store submissions.
- `backup-tests-20261018.log`: 19 backup tests pass, including a confirmed synthetic P1→P2 register round trip with the project archive.
- `typecheck-20261018.log`, `web-build-20261018.log`, and the `web-build-smoke-20261018.json` report: TypeScript and web build pass; built output renders on desktop and mobile without console/page errors or horizontal overflow.
- `browser-run-r5/browser-results.json`: isolated synthetic browser run passes 37/37 operations with zero browser errors. It registers P1, explicitly links P2 as superseding P1, requires review after the link, confirms and selects P2, retrieves P1 from the project selector, reloads, and verifies P1 is Superseded while P2 is Current.
- Screenshots in `browser-run-r5/` show unregistered sources, the stale-current review state, P1 retrieval, the post-reload register, P2 current status, and tablet layout. They were visually inspected.
- The industry-spec register parser now counts privacy-redacted IDs and states without reconstructing removed labels. Its 11-test validator suite passes, along with all 8 A–Z assessment/crosswalk tests; the initial failing run is retained as a diagnostic.
- `az-checklist-final-r4-20261018.log` — all 20 checklist, validator, and audit-crosswalk tests pass. The generated catalogue retains 375 requirements and 7 verified statuses; it has 4 actual checkbox ticks, with D-09 as the only new tick in this slice.
- `source-register-final-20261018.log` — 26 focused revision-register, store-boundary, and portable-backup tests pass; `typecheck-final-20261018.log` records a successful TypeScript check.
- `web-build-final-r2-20261018.log` — rebuilt web output succeeds. `az-d09-build-final-r2-20261018.json` — the built A–Z report responds 200 on desktop and mobile, with no console/page errors or horizontal overflow. The desktop and mobile screenshots in this folder show the checked D-09 row; the desktop title remains below the sticky toolbar.
- `diff-check-final-r4-20261018.log` — `git diff --check` passes after the generated CSV uses the repository's LF convention.
- `browser-run-r5/sha256-manifest.json` and `browser-run-r5/run-binding.json` bind the isolated synthetic interaction proof to its artifacts. Earlier failed attempts are retained separately and are not used as passing evidence.

Evidence and generated in-app A–Z output remain synthetic/general; no customer drawing, private screenshot, or customer-derived fixture was used. Three pre-existing rows (Q-03, Q-14, Z-12) have a `verified` state but no checkbox tick; this slice leaves those legacy assessments untouched pending row-specific re-review. The built smoke reports an existing missing custom `public/og.jpg` brand note; the checklist view itself renders correctly.

Jev reviewed the exact D-09-only delivery on 2026-10-18; accuracy, coverage and clarity all received approve. The exact request and response are preserved in the local Codex review receipt `xray-az-d09-checkoff-20261018-root-v1/receipt-v2.json`. The current combined checkpoint is `az-audit-drawing-register`, selected by Codex under Daniel's updated rule; a fresh review covers the aggregate commit.

No customer plan, private screenshot, or customer-derived fixture is to be opened or added.
