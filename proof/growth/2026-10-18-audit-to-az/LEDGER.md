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

### SC-01 — Audit crosswalk and in-app count repair [in-progress]

DONE (machine): generated crosswalk covers all 53 actionable findings and 5 positive observations, each of 109 positional labels once; all 375 requirement IDs remain unique and their reviewed states match the checklist; 28 categories / 68 profiles / 33 benchmark sources; focused tests and TypeScript pass.
DONE (human): in-app Proof → Evidence & exports register shows 375 / 68, a searchable A–Z, the expanded audit crosswalk and clickable requirement targets. Desktop/tablet screenshots inspected; 18/18 browser operations pass with zero browser errors and no horizontal overflow.
Files: crosswalk source/tests, generator, generated catalogue and report, Proof count component/helper/tests, A–Z task register, branch ledger, mind-map TODO, this proof packet.
Depends on: none.
Notes: proof is in `steps/SC-01.md`; the first checker run compared against unreviewed default states and failed. It was corrected to compare against `PROFESSIONAL-A-Z-CHECKLIST.md`; the failed run remains recorded.
Commit: Jev approved the exact staged content on 2026-10-18; local `az-audit-crosswalk` checkpoint is next.

### SC-02 — Persisted top-row layout and assistant seam [pending]

DONE (machine): restore small saved heights without clipping or nested scrollbars; anchor collapse controls to each row rather than a stale viewport seam; test persisted legacy values and resize/collapse/reopen/reset paths.
DONE (human): verify controls and drawing/model area at desktop and tablet; assistant expanded/collapsed states do not cover source evidence; no console errors.
Files: expected `src/studio/AdjustableTopRow.tsx`, `src/studio/adjustableTopRow.css`, and focused tests only after final boundary review.
Depends on: SC-01.
Notes: maps AF-52 / U-03 and the user's exact saved-height/seam diagnosis. Read-only parallel review recommends this as the next bounded implementation. No changes in this slice yet.
Commit: —.

### SC-03 — Project/source identity, drawing register, and revisions [pending]

DONE (machine/human): explicit source identity through page use, drawing classification, revision comparison, multi-file relationships, missing-document review, diagnostics and project isolation; synthetic/public fixtures only.
Files: select by the smallest actual code boundary after SC-02; no predetermined broad rewrite.
Depends on: SC-01; preserve source identity invariants.
Maps: AF-02, AF-05–AF-09, AF-35, AF-53.
Commit: —.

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
