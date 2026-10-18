# Ledger: Full app audit to A–Z delivery

Approved: yes @ 2026-10-18 (Daniel asked to map the full audit into the in-app A–Z, fix its count, work findings in evidence-backed stages, and use parallel agents.)
Baseline commit: `69d2a93859cf1e2ec504f162b41c38110ce66ff8`
Baseline branch: `codex/automatic-live-plan-trace-20261017`
Graph / boundary: One repository and existing branch. No worktree, merge, push, deployment, customer drawing, customer screenshot, or customer-derived fixture.

## Epic goal

Map the generalized Full App Audit to the Professional A–Z requirements without changing their review states, correct the in-app requirement/profile count, then implement the audit's agreed gaps in small dependency-ordered slices with executable or visual evidence. Keep private customer material out of the app, generated catalogue, fixtures, screenshots, proof, and future-work examples.

The crosswalk contains 53 grouped actionable findings plus 5 positive audit observations. It uses 109 generated section/item-position labels because the audit supplied no stable finding IDs. These labels identify where each note appears; they are not original citations, source links, or proof of implementation. The stale roof diagram and color refresh requested on 2026-10-18 remain a deferred TODO and are outside the current implementation.

## Scope guardrails

- Preserve all 375 A–Z requirements, their reviewed states, and 68 industry profiles.
- A mapped requirement is a scope relationship, not an implementation claim.
- Use synthetic or explicitly approved public fixtures for future acceptance; do not package or display customer plans, customer names, source hashes, or customer project imagery.
- Stage exact paths only. Do not reset, clean, rewrite history, create a worktree, or publish/deploy.
- Commit each completed slice only after its exact diff and proof are recorded and Jev reviews the exact delivery content. Daniel supplied `az-audit-crosswalk` for SC-01.

## Slices

### SC-01 — Audit crosswalk and in-app count repair [done]

DONE (machine): generated crosswalk covers all 53 actionable findings and 5 positive observations, each of 109 positional labels once; all 375 requirement IDs remain unique and their reviewed states match the checklist; 28 categories / 68 profiles / 33 benchmark sources; focused tests and TypeScript pass.
DONE (human): in-app Proof → Evidence & exports register shows 375 / 68, a searchable A–Z, the expanded audit crosswalk and clickable requirement targets. Desktop/tablet screenshots inspected; 18/18 browser operations pass with zero browser errors and no horizontal overflow.
Files: crosswalk source/tests, generator, generated catalogue and report, Proof count component/helper/tests, A–Z task register, branch ledger, mind-map TODO, this proof packet.
Depends on: none.
Notes: proof is in `steps/SC-01.md`; the first checker run compared against unreviewed default states and failed. It was corrected to compare against `PROFESSIONAL-A-Z-CHECKLIST.md`; the failed run remains recorded.
Commit: `65ddce82` (`az-audit-crosswalk`); Jev approved the exact staged snapshot on 2026-10-18.

### SC-02 — Persisted top-row layout and assistant seam [done]

DONE (source): rows size to intrinsic content even when the saved height is smaller; the collapse target occupies a 44px row-local column and its chevron is pinned to the collapsed row's right edge. Focused CSS contract tests pass.
DONE (render smoke): fresh empty-project desktop/mobile smoke has no console/page errors and no horizontal overflow; both screenshots were inspected.
DONE (interaction): isolated 54/54-operation browser scenario seeds legacy 68px/44px heights, imports only a synthetic SVG, verifies row bounds and scrollbar/overlap behavior, collapse and reload, keyboard and pointer resizing, saved height and real two-click reset, and tablet/mobile layout. The browser reports zero errors.
Files: `src/studio/AdjustableTopRow.tsx`, `src/studio/adjustableTopRow.css`, `src/studio/adjustableTopRow.test.ts`, `scenarios/top-row-layout.json`, and proof under `evidence-sc-02-final/` and `evidence-sc-02-interaction-r10/`.
Depends on: SC-01.
Notes: maps AF-52 / U-03 and the user's exact saved-height/seam diagnosis. The focused fix is proven; the broader U-03 checklist item remains partial. The browser run did not use customer material or assert tracing-engine output.
Checkpoint names: `top-row-content-fit` covers the saved-height/content-fit portion; `top-row-layout` names the complete SC-02 slice. They were delivered together in one commit: `f21c09af` (`top-row-layout`). Jev approved the exact staged snapshot on 2026-10-18.

### SC-03 — Project/source identity, drawing register, and revisions [pending]

DONE (machine/human): explicit source identity through page use, drawing classification, revision comparison, multi-file relationships, missing-document review, diagnostics and project isolation; synthetic/public fixtures only.
Files: select by the smallest actual code boundary after SC-02; no predetermined broad rewrite.
Depends on: SC-01; preserve source identity invariants.
Maps: AF-02, AF-05–AF-09, AF-35, AF-53.
Commit: —.

#### SC-03a — Conflict-safe plan-content persistence [implementation verified; scoped sub-slice]

DONE (machine): 54 focused document/workspace/evidence/backup tests pass, including stale imports, source-byte and revision snapshots, page-count/hash/kind/MIME checks, conflicting document-ID preservation, and a synthetic 5,001-page PDF rejected by backup parsing before the restore asset loop; TypeScript and diff checks pass.
DONE (human): non-visual storage boundary; source identity is checked before its bytes are persisted or restored. This sub-slice does not prove project-switch UI flows or browser concurrency.
Files: `src/studio/documentContract.ts`, `src/studio/documents.ts`, `src/studio/documents.test.ts`, `src/studio/evidenceStore.test.ts`, `src/studio/projectBackup.ts`, `src/studio/projectBackup.test.ts`, `src/studio/store.ts`, `proof/growth/2026-10-18-audit-to-az/steps/SC-03a.md`, its focused test/typecheck evidence, and `walkthrough.md`.
Depends on: SC-01; preserves source identity invariants.
Notes: `MAX_PLAN_PAGES` is enforced both for ordinary imports and for plans embedded in portable project backups. The restore-port regression proves the invalid backup is rejected before IndexedDB opens; a direct fake-IndexedDB transaction `add`-count assertion remains outside this sub-slice.
Checkpoint name: `plan-store-integrity` (Daniel supplied).

#### SC-03b — Project-scoped plan bytes and active-source isolation [implementation, focused checks, targeted browser journey, Jev approved]

DONE (machine): plan bytes now use a project/document composite key in a v2 IndexedDB store. The v1 globally keyed store is preserved; legacy content is promoted only when actual bytes and metadata match the exact requested project revision. Import, load, delete, backup/preflight, restore and active runtime source/model state carry project identity. Current and target backup namespaces remain separate when document IDs repeat. Focused tests 114/114, TypeScript, and `git diff --check` pass.
DONE (browser): seven checks pass in a fresh isolated browser context with synthetic SVGs only: import Project A, reuse its document ID with different bytes in Project B, confirm scoped reads, reload Project B, export its archive, review and restore it, and confirm Project A remains intact. Browser errors: 0. Five screenshots were visually inspected.
Files: scoped storage contract/implementation and tests, project-aware store/runtime and tests, backup/preflight/restore callers and tests, `PROFESSIONAL-A-Z-CHECKLIST.md` notes for B-04/B-09, `proof/growth/2026-10-18-audit-to-az/steps/SC-03b.md`, focused/typecheck/full-suite logs, browser harness/report/screenshots, and `walkthrough.md`.
Depends on: SC-03a; preserves the same source-identity checks.
Limits: the legacy store remains global and unassigned rows are not guessed into projects. Five broader source-suite tests still fail because they read the absent `public/models/fixture/source-building.json` (`ENOENT`); 2,300/2,305 passed. The missing fixture was not restored or recreated. Browser evidence covers one isolated synthetic workflow, not cross-browser/device behavior, competing-tab concurrency, a same-project drawing switch, or every import/project/archive/restore surface. Drawing register, relations, revision lineage/comparison and other SC-03 work remain open.
Checkpoint: Daniel supplied `project-plan-isolation`; Jev approved the exact reviewed snapshot on 2026-10-18. SC-03 remains pending.

### SC-04 — Calibration, takeoff reconciliation, and evidence exports [pending]

DONE (machine/human): per-sheet calibration, fragmented/duplicate/missing geometry reconciliation, trade classification, quantity provenance and itemized evidence exports; no unsupported quantity promoted to verified.
Maps: AF-01, AF-04, AF-10–AF-15.
Depends on: SC-03.
Commit: —.

### SC-05 — Design, site, ground model, services, and slab [pending]

DONE (machine/human): source-backed design continuity, levels/datums, renovation states, design checks, exchange-loss reporting, site survey/setout, earthworks limits, services, external work and foundation/slab sequence.
Maps: AF-03, AF-16–AF-26, AF-40–AF-44.
Depends on: SC-03 and SC-04 where their evidence contracts are shared.
Commit: —.

### SC-06 — Source-linked model and cumulative construction stages [pending]

DONE (machine/human): distinguish traced/authored/estimated parts, count each visible piece, preserve prior stages, keep viewer controls source-bound, and sequence framing/roof/envelope/services/finishes/commissioning/closeout.
Maps: AF-27–AF-29 and AF-45–AF-51.
Depends on: SC-05.
Commit: —.

### SC-07 — Estimate, rate provenance, readiness, and revisions [pending]

DONE (machine/human): reviewable cost structure, versioned rates, readiness blockers, source-aligned cost packages and frozen estimate revisions.
Maps: AF-30–AF-34.
Depends on: SC-04 and SC-06.
Commit: —.

### SC-08 — Local rules, compact citations, assistant controls, and diagnostics [pending]

DONE (machine/human): selectable/updatable jurisdiction rules with edition/effective date; compact clickable source passages; reviewed assistant proposals bound to the active project; privacy-safe diagnostic states.
Maps: AF-36–AF-39.
Depends on: SC-03–SC-07 wherever the check consumes those records.
Commit: —.

### SC-09 — Final cross-project regression and closeout [pending]

DONE (machine/human): end-to-end identity, revisions, exports, reloads and project isolation proven on synthetic/public fixtures; every audit note remains mapped and no mapped state is mistaken for implementation.
Maps: AF-53 plus prior-slice regression.
Depends on: SC-02–SC-08.
Commit: —.

## Parallel review record

Three requested independent read-only reviews completed. They made no file changes. The crosswalk review found the five positive observations omitted from the first 53-row version; SC-01 now includes them. The next-slice review identified the persisted-row clipping and assistant seam as a bounded follow-on. Independent catalogue review confirmed the catalogue counts and download/report integration. Review evidence is summarized in the turn record; Jev's exact-content review remains the delivery gate.
