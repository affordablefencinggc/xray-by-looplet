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
- Commit each completed slice only after its exact diff and proof are recorded and Jev reviews the exact delivery content. Codex selects a concise checkpoint name unless Daniel supplies one; Daniel supplied `az-audit-crosswalk` for SC-01.

## Slices

### SC-01 — Audit crosswalk and in-app count repair [done]

DONE (machine): generated crosswalk covers all 53 actionable findings and 5 positive observations, each of 109 positional labels once; all 375 requirement IDs remain unique and their reviewed states match the checklist; 28 categories / 68 profiles / 33 benchmark sources; focused tests and TypeScript pass.
DONE (human): in-app Proof → Evidence & exports register shows 375 / 68, a searchable A–Z, a collapsible audit crosswalk disclosure (collapsed by default), and clickable requirement targets. Desktop/tablet screenshots inspected; 18/18 browser operations pass with zero browser errors and no horizontal overflow.
Files: crosswalk source/tests, generator, generated catalogue and report, Proof count component/helper/tests, A–Z task register, branch ledger, mind-map TODO, this proof packet.
Depends on: none.
Notes: proof is in `steps/SC-01.md`; the first checker run compared against unreviewed default states and failed. It was corrected to compare against `PROFESSIONAL-A-Z-CHECKLIST.md`; the failed run remains recorded.
Commit: `65ddce82` (`az-audit-crosswalk`); Jev approved the exact staged snapshot on 2026-10-18.

#### SC-01b — Reconcile the visible progress summary and recheck Q-03 [verified; included in combined checkpoint]

DONE (source, as of SC-01b): the checklist summary matched the 375 item-level assessments (7 verified, 98 partial, 250 gap, 19 dependency-blocked, 1 failed). A regression test compares the summary table with the individual rows. The previous 2026-09-19 headline was corrected from 116/375 to the actual historical 104/375; SC-01b's scoped evidence raised this to 105/375. SC-01d later rechecked two stale `verified` assessments and corrected that snapshot's total to 5 verified and 100 partial.
DONE (A–Z): Q-03 was ticked after a then-current D-09 UI example met its literal acceptance with a matching source change, synthetic fixture identity, executed logs, built output, and inspected desktop/mobile screenshots. The explanation no longer claims the hook mechanically compares screenshots with diffs. At the SC-01b snapshot, checked rows were B-01, B-07, B-10, D-09, and Q-03. Q-14 and Z-12 were later reassessed from their literal acceptance criteria and moved from stale verified labels to partial; both remain unchecked.
DONE (checks): 18/18 assessment/crosswalk and privacy-row validator tests pass; typecheck and web build pass; built report responds 200 at desktop/mobile, with no console/page errors or horizontal overflow. Screenshots visually inspected.
Files: `PROFESSIONAL-A-Z-CHECKLIST.md`, `planning/professional-coverage/audit-crosswalk.test.mjs`, generated catalogue/report/CSVs, `proof/growth/2026-10-18-audit-to-az/steps/SC-01b.md`, and linked evidence in `evidence-sc-03c/`.
Depends on: SC-03c's D-09 evidence; does not broaden D-09's acceptance.
Commit: included in `az-audit-drawing-register`; Codex selected this checkpoint under Daniel's updated rule. Jev approved the earlier SC-01b progress answer on 2026-10-18; the exact combined snapshot is receiving a fresh review.

#### SC-01c — Show checked rows separately from verified assessments [verified]

DONE (source): the generated A–Z report now displays the number of actually checked acceptance rows separately from the number of rows assessed as verified. Its note explains that verified status can still remain unchecked until current row-specific evidence is reviewed. This makes the ongoing checklist progress explicit without changing any A–Z state or checkbox.
DONE (checks): at the SC-01d snapshot, catalogue generation retained 375 requirements / 68 profiles; the focused crosswalk suite passed 8/8; typecheck exited 0; production build succeeded; and the served A–Z report returned HTTP 200 with separate 5-checked / 5-verified counters after the status corrections. Fresh desktop/mobile browser capture passed 9/9 with zero browser errors and no mobile overflow.
No new A–Z row was checked by this display-only slice. It is not product-feature acceptance evidence.
Files: `planning/professional-coverage/generate.mjs`, `planning/professional-coverage/audit-crosswalk.test.mjs`, generated `public/industry-coverage/` files, and `proof/growth/2026-10-18-audit-to-az/evidence-sc-01c/`.
Evidence: original 5-checked / 7-verified historical snapshot remains at `evidence-sc-01c/`; current visual recheck is `evidence-sc-01c-browser-r1/`. Jev approved the earlier SC-01c progress answer on 2026-10-18; the exact combined checkpoint is receiving a fresh review.

#### SC-01d — Reassess stale A–Z states against current acceptance [verified; no new checkmarks]

DONE (assessment): Q-14 and Z-12 were independently checked against their literal acceptance criteria and current source. Q-14 lacks a distinct `planned` state in the A–Z and has no current test demonstrating all four required states remain distinct. Z-12's policy is stated and a separate task-ledger gate exists, but A–Z rows do not track dependencies or reopen when code, proof, or build evidence changes. Both labels were stale; each is now `partial`, with its remaining boundary recorded in the row. Both checkboxes stay open.
DONE (machine): the catalogue regenerated with 375 rows, 5 verified, 100 partial, 250 gap, 19 dependency-blocked, and 1 failed. The checked IDs remain B-01, B-07, B-10, D-09, and Q-03. Focused A–Z/crosswalk tests pass 7/7; the locally served report returns HTTP 200 and includes both rows as partial and the separate five checked/five verified counts. Evidence is in `evidence-sc-01d/`.
No feature row was completed in this reassessment, so no new checkbox was ticked. The SC-01c report was subsequently inspected at desktop and mobile in `evidence-sc-01c-browser-r1/`; it showed the corrected 5/5 checked/verified counters and no mobile overflow, not completion of Q-14 or Z-12.
Files: `PROFESSIONAL-A-Z-CHECKLIST.md`, regenerated report/catalogue/CSVs and validation summary, `planning/professional-coverage/audit-crosswalk.test.mjs`, `steps/SC-01d.md`, and `evidence-sc-01d/`.
Jev reviewed the exact response on 2026-10-18; accuracy, coverage, and clarity all approved. Request SHA-256 `6c1f2770038a7b1f17f76d69d01851b80d390d0a1ff2ae524abccb4c140d42dc`; request and receipt: `C:/Users/danie/.codex/reviews/xray-az-checkoff-followthrough-20261018-r2.request.json` and `C:/Users/danie/.codex/reviews/xray-az-checkoff-followthrough-20261018-r2.receipt.json`.
Checkpoint: included in `az-audit-drawing-register`; Codex selected this checkpoint under Daniel's updated rule.

#### SC-01e — Separate direct A–Z coverage from related scope and uncovered gaps [done]

DONE (machine): the 58 audit notes now classify their checklist relationships as direct matches, related scope, or explicit uncovered acceptance. The generated report retains all 53 actionable findings, 5 positive observations, 109 positional labels, 375 requirements and their reviewed states. Summary: 114 direct links, 298 related links, 54 uncovered acceptance gaps. The crosswalk no longer emits the redacted D-01 mapping. Generator passes; focused crosswalk tests pass 8/8; `git diff --check` passes with only existing line-ending warnings.
DONE (human/browser): the guarded raw-CDP scenario passes 9/9 operations at 1280×800 and 390×844, captures both screenshots, and reports zero browser errors. I inspected both images. At mobile width the document is 375px wide within the 390px viewport; the crosswalk table intentionally scrolls inside its labelled region (977px content inside 317px) and tells users to swipe/scroll. No page-level horizontal overflow.
At the SC-01e snapshot, no A–Z row was newly checked; the total then was 5 checked and 5 verified. Direct and related mapping is scope only, never evidence that the finding is implemented.
Files: `planning/professional-coverage/audit-crosswalk.mjs`, new `audit-crosswalk-relations.mjs`, `audit-crosswalk.test.mjs`, `generate.mjs`, generated `public/industry-coverage/` outputs, `scenarios/sc-01e-crosswalk-report.json`, `steps/SC-01e.md`, `evidence-sc-01e-browser-r3/`, and `walkthrough.md`.
Depends on: SC-01 progress/counter corrections; does not change assessment states.
Checkpoint: `az-audit-drawing-register`, commit `56300c7d`. Jev approved the exact staged snapshot on 2026-10-18; receipt `C:/Users/danie/.codex/reviews/xray-az-audit-drawing-register-20261018-r2.receipt.json`.

#### SC-01f — Correct audit crosswalk scope and uncovered requirements [verified]

DONE (machine): corrected site/civil, exact source-region, report/hold-point, live-trace, estimate-subtotal, typed-document, and roadmap mappings. Construction-sequence findings no longer claim direct A–Z coverage from nearby functional requirements. Generator preserved 53 actionable findings, 5 strengths, 58 notes, 109 positional references, all 375 requirement IDs and existing reviewed states. At the SC-01f snapshot, the crosswalk had 96 direct links, 328 related links, and 59 uncovered acceptance gaps. Focused crosswalk tests passed 9/9; generation and `git diff --check` passed.
DONE (human/browser): at the SC-01f snapshot, the report page passed 9/9 operations at 1280×800 and 390×844 with zero browser errors. The mobile document was 375px wide at a 390px viewport; the labelled crosswalk table scrolled inside its own region. Both screenshots were visually inspected. The then-running app server on port 8080 returned HTTP 200 with the corrected summary and remained running. The project drawing-register styling fix was already in `01d892df`; separate synthetic browser proof showed the expected light theme and aligned compact radios.
At the SC-01f snapshot, no A–Z state or checkbox changed; 5 rows were checked and 5 were assessed verified. Crosswalk links are scope mapping, not implementation evidence.
Files: `planning/professional-coverage/audit-crosswalk.mjs`, `audit-crosswalk-relations.mjs`, `audit-crosswalk.test.mjs`, generated `planning/professional-coverage/validation.json` and `public/industry-coverage/`, `proof/growth/2026-10-18-audit-to-az/scenarios/sc-01f-crosswalk-correction.json`, `steps/SC-01f.md`, `evidence-sc-01f-browser-r2/`, and this ledger plus `walkthrough.md`.
Depends on: SC-01e; preserves the catalogue and assessment states.
Checkpoint: `az-crosswalk-accuracy` (selected by Codex under Daniel's updated rule).

#### SC-01g — Remove stale, unreviewed public proof images [verified; no A–Z state changes]

DONE (source): removed orphaned DWG screenshot outputs that were not referenced by the generated report but remained directly downloadable. The generator now publishes no screenshot unless an image is reviewed and explicitly allowlisted; the empty section explains that no reviewed synthetic captures are available yet. The roof-facade summary is now unassessed from the current public evidence set.
DONE (checks): at the SC-01g snapshot, the generated report had 375 requirements / 68 profiles, the same five checked IDs, and unchanged assessment states. The report route returned HTTP 200; both old image URLs returned HTTP 404; an isolated synthetic browser check previously found zero images and zero browser errors. Static verification at that snapshot confirmed the neutral unassessed text, no gallery images, and the same catalogue/checks. No removed image contents were opened or copied.
Files: `planning/professional-coverage/generate.mjs`, `planning/professional-coverage/industries.mjs`, `public/industry-coverage/index.html`, `public/industry-coverage/catalogue.json`, removal of two stale images under `public/industry-coverage/proof/`, `planning/professional-coverage/public-assets.test.mjs`, `steps/SC-01g.md`, and `evidence-sc-01g/`.
Depends on: SC-01f; preserves all catalogue and assessment states.
Checkpoint: `public-proof-cleanup` (selected by Codex under Daniel's updated rule).

#### SC-01h — Preserve compound audit acceptance in the A–Z crosswalk [verified; no A–Z state changes]

DONE (mapping): AF-03 now retains versioned/attributable authored edits and changed-versus-source-linked parts; AF-22 explicitly preserves separate surveyed/interpreted layers; AF-27 includes quantity basis; AF-28 requires an animated as well as reversible cumulative sequence. These criteria are present in both the rendered finding and explicit uncovered text where the A–Z does not accept them.
DONE (machine): at the SC-01h snapshot, generated outputs contained 375 requirements, 68 profiles, 5 checked rows, and 5 rows assessed verified. The crosswalk had 53 actionable findings, 5 strengths, 109 positional references, 96 direct links and 328 related links; explicit uncovered gaps rose from 59 to 61. Focused tests passed 10/10; generator and `git diff --check` passed.
DONE (browser): generated report returned HTTP 200; a desktop/mobile browser run verifies the AF-28 animation wording, no browser errors, and 390px document width with table overflow contained in the labelled mobile region. Both screenshots were inspected; only the generalized generated report was used. The current 8080 app view was also rechecked in an isolated browser with `Synthetic-A101-P1.svg`: cream theme, native 18px radios, no overflow and no browser errors. The uploaded dark register screenshot is not the current preview styling.
Files: `planning/professional-coverage/audit-crosswalk.mjs`, `audit-crosswalk-relations.mjs`, `audit-crosswalk.test.mjs`, generated `public/industry-coverage/catalogue.json` and `index.html`, `steps/SC-01h.md`, `evidence-sc-01h/`, and `walkthrough.md`.
Depends on: SC-01f; no requirement states or checkboxes changed.
Checkpoint: `az-crosswalk-criteria-retention` (selected by Codex under Daniel's updated rule).

#### SC-01i — Lock audit-reference positions without retaining source text [verified; no A–Z state changes]

DONE (source check): a content-free manifest records all 109 audit reference IDs, their Markdown heading/item anchors, and normalized SHA-256 digests. The verifier accepts an explicit path or `XRAY_GENERALIZED_AUDIT_PATH`; it records neither the source path nor note text. The local generalized audit verifies 109/109 references.
DONE (regression): six synthetic tests cover normalization, source-text omission, unchanged input, edited/reordered items, fail-closed anchor/order changes, and invalid positions. The broader professional-coverage regression suite passes 21/21, and these checks are included in the repository test command.
Limits: hashes prove text/position stability only, not that a mapping is semantically correct. A clean checkout needs the caller to provide the generalized audit file to run the source comparison; no audit snapshot or customer file is bundled.
Files: `planning/professional-coverage/audit-reference-lock.mjs`, `audit-reference-lock.json`, `generate-audit-reference-lock.mjs`, `verify-audit-reference-lock.mjs`, `audit-reference-lock.test.mjs`, `package.json`, `steps/SC-01i.md`, and `evidence-sc-01i/`.
Depends on: SC-01h reference index; no A–Z assessment or checkbox changes.
Checkpoint: `audit-reference-lock` (selected by Codex under Daniel's updated rule).

#### SC-01j — Reassess U-13 sample isolation evidence [partial; no A–Z state changes]

DONE (assessment): U-13 now distinguishes unit-tested active-source/PDF/engine/size/hash gates from existing synthetic browser evidence for source-bound model selection and stale-link behavior. The row remains partial and unchecked; no end-to-end onboarding or new-job isolation journey is claimed.
DONE (checks): the focused live-trace suite passes 7/7 with no failures or skips; `git diff --check` exits 0. Evidence and step record: `steps/SC-01j.md`, with the prior synthetic browser evidence linked in `steps/SC-04g.md`.
Limits: this is an evidence wording correction, not new product behavior, a fresh privacy scan, or an A–Z acceptance pass. No customer drawing was inspected.
Checkpoint: `u13-isolation-evidence-reassessment` (selected by Codex under Daniel's updated naming rule).

#### SC-01k — Label the full A–Z register count accurately [verified bounded wording slice; no A–Z state changes]

DONE (source): the generated report calls the 375-row total “Requirements in A–Z register” instead of “Testable requirements.” The latter incorrectly suggested every catalogued row was currently testable, including dependency-blocked and not-yet-implemented items. The regression derives the expected count from the catalogue and checks the full-register label, stale-label absence, and matching visible denominator.
DONE (checks): at the SC-01k snapshot, the professional-coverage tests passed 14/14. A fresh isolated raw-CDP browser run passed 9/9 operations at desktop (1440×960) and tablet (1024×768), confirmed 375 rows and the “375 of 375 requirements shown” denominator, reported no document overflow and zero browser errors, and captured screenshots inspected at both sizes. The report then showed 8 checked and 8 assessed-verified rows; this wording slice changed neither status nor checkbox.
Limits: display wording only; no row's implementation or acceptance status changes. The isolated Vite runner's temporary server stderr recorded seven aborted HTTP requests (`ECONNRESET`, status 500), one standard-input `EPIPE`, and a Node `DEP0190` warning. Their timing and cause were not established; the browser run itself completed with zero browser errors. No customer data, phone-sized viewport, native build, deployment, or engineering/compliance acceptance is claimed. The user-facing 8080 preview remained running; the isolated browser preview and browser process were cleaned up.
Evidence and step record: `proof/growth/2026-10-19-az-register-label/`, `steps/SC-01k.md`.
Files: `planning/professional-coverage/generate.mjs`, `planning/professional-coverage/public-assets.test.mjs`, generated `public/industry-coverage/index.html`, scenario, browser report/screenshots and focused test output.
Checkpoint: `az-register-label-honesty` (Codex-selected), source/proof commit `60b786c00341ce64ca0f1846eb1fdecb3b73d276`. Fast-forward pushed to `origin/codex/automatic-live-plan-trace-20261017` and verified with `git ls-remote`; the separate `github` remote was not changed. Jev approved the exact source/proof text, evidence, and exact-path scope; request SHA-256 `8664e035973de5d4fd75f84d43e017c1d675621c5c134bd172bc5fb0ae33d504`, receipt `proof/growth/2026-10-19-az-register-label/jev-review-receipt-r2.json`. No A–Z checkbox was changed.

#### SC-01l — Correct AF-13 audit-gap attribution [verified crosswalk correction; no A–Z state changes]

DONE (mapping): AF-13 now records the A–Z catalogue gap for the audit's complete evidence-export field set. The prior crosswalk text described independent geometric validation of operator-selected model-part links, which is a separate post-audit product gap from later Takeoff work. That geometric limitation remains open under the SC-04g/T-12 record and is no longer attributed to AF-13's source audit. Its original `S2-G06` positional reference is unchanged.
DONE (machine): source lock verifies all 109 audit reference positions; generation reports 375 unique requirements, 68 unique profiles, 58 notes (53 actionable, 5 strengths), and 109 unique reference positions. Requirement/profile IDs, all reviewed row states, all checked ticks, and crosswalk summary counts remain unchanged (96 direct links, 328 related links, 61 uncovered gaps). Focused crosswalk/reference-lock tests pass 18/18; `git diff --cached --check` passes after removing a temporary source-diff artifact that contained a whitespace-only patch context line. The current report route returned HTTP 200 and includes the corrected wording; this content fetch did not assess browser console errors.
Files and evidence: `planning/professional-coverage/audit-crosswalk-relations.mjs`, `planning/professional-coverage/audit-crosswalk.test.mjs`, regenerated `public/industry-coverage/catalogue.json`, `public/industry-coverage/index.html`, `planning/professional-coverage/validation.json`, `steps/SC-01l.md`, and `proof/growth/2026-10-19-audit-to-az-crosswalk-correction/evidence/`. The source audit itself is not copied into the repository.
Limits: mapping correction only; does not implement the export field acceptance or geometric correspondence, change counts, or check an A–Z row. It uses no customer plan or derived geometry and makes no engineering/compliance, production/native build, or deployment claim.
Checkpoint: `az-af13-crosswalk-scope`; Jev review and commit recorded in `steps/SC-01l.md` and evidence after the exact staged snapshot is approved.

#### SC-01m — Make A–Z delivery states legible [verified display slice; no assessment changes]

DONE (source): the generated register explains that A–Z rows are product targets, not test failures; shows counts and plain-language meanings for all seven states; filters by state; marks only rows whose notes explicitly contain `POST-V1-BACKLOG`; and updates visible/checked/deferred counts. The state data, IDs, checked flags and acceptance statements are unchanged.
DONE (checks): focused coverage/crosswalk tests pass 15/15. Guarded CDP run passes 13/13 operations with zero browser errors; it checks every state filter, reset to all 375 rows, mobile 390×844 without horizontal overflow, and a 44px filter control. Desktop/mobile screenshots were inspected. The 8080 preview serves this report with HTTP 200.
Assessment reconciliation at the SC-01m snapshot: the reviewed repository checklist was 8 verified and checked, 98 partial, 249 gap, 19 dependency-blocked and 1 failed. 187 rows were explicitly deferred to Post-V1. The supplied catalogue copy was stale and differed on 11 row assessments/evidence details; it was not written back. See `proof/growth/2026-10-19-az-status-clarity/SC-01m.md`.
Limits: display-only; no capability implementation, checklist check, production build, deployment, device touch test, customer source, or engineering/compliance acceptance is claimed. The broader A–Z implementation epic remains open.
Checkpoint: `az-status-clarity`; source/proof commit and Jev receipt will be linked in `COMPLETE-CHECKLIST.md` after the exact staged review.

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

#### SC-03c — Project drawing register and explicit revision lineage [implementation verified; scoped acceptance]

DONE (machine): project-owned drawing records bind each registered issue to an imported document ID and exact SHA-256. Identity, lineage and current issue are operator-confirmed; ambiguous or stale lineages stay in review. Seven focused register/store tests plus 19 backup tests, 20 checklist/validator/crosswalk tests, TypeScript, the web build and `git diff --check` pass. The industry-spec parser now includes privacy-redacted rows by ID/state without restoring removed requirement text. At the time of SC-03c evidence, the generated A–Z had 375 requirements, 7 `verified` states and 4 actual checkbox ticks, with D-09 the sole new tick in that slice; SC-01c later reconciled checked count, and SC-01d later corrected stale Q-14/Z-12 assessments.
DONE (browser): isolated synthetic workflow passes 37/37 operations with zero browser errors. P1 remains retrievable after P2 is linked; a stale current selection requires review; after confirming metadata and choosing P2, P1 is visibly Superseded and P2 Current, including after reload. Tablet register has no overflow and all actions meet 44px touch targets. The final built A–Z route renders at desktop/mobile with clean console and no horizontal overflow; screenshots show the D-09 tick below the sticky toolbar.
Files: source register schema/model/UI/store integration, focused tests, project-backup round-trip test, privacy-safe A–Z parser/test update, D-09 assessment and regenerated in-app report, `proof/growth/2026-10-18-audit-to-az/steps/SC-03c.md`, and `proof/growth/2026-10-18-audit-to-az/evidence-sc-03c/`.
Limits: manual metadata and lineage only; no title-block OCR, revision overlays/comparison, automatic latest-issue inference, native build, or deployment proof. D-09's stated acceptance is verified; broader SC-03 and all other A–Z rows remain as previously assessed. Q-03 is verified and ticked. Q-14 and Z-12 were later reassessed as partial in SC-01d.
Jev approved the exact D-09-only delivery on 2026-10-18 (accuracy, coverage and clarity all approve); exact request and response are preserved in the local Codex review receipt `xray-az-d09-checkoff-20261018-root-v1/receipt-v2.json`. This code and evidence are included in `az-audit-drawing-register`, selected by Codex under Daniel's updated rule; the combined checkpoint receives a fresh review.

#### SC-03d — Source register visual repair [verified bounded UI slice]

DONE (source): the theme-token, radio sizing, and Project-dialog layout repairs are already committed in `01d892df`, `af8733b8`, and `0a7fc1cf`. This recheck made no application-source edits.
DONE (browser): a source-bound isolated capture against the running 8080 preview used a generated synthetic SVG only. The report records checkout root, branch, HEAD `4efe6654`, listener ownership, and SHA-256 for four relevant source files; all four match HEAD. At 1280×800 and 390×844, the light theme matches the workbench colors, radio controls are 18×18px with 44px labels and a 9px gap, and the Project dialog/register have no horizontal overflow. The alternate dark theme resolves to charcoal and light text; browser errors: zero. Screenshots were visually inspected.
Files: `steps/SC-03d.md`, `walkthrough.md`, `COMPLETE-CHECKLIST.md`, and the source-bound synthetic capture under `proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080/`.
Limits: the user-provided image differs from this source-bound capture. A separate exact-route check shows `/industry-coverage/index.html` has no Project dialog/register, Project buttons, or iframe, so that document does not generate the visible dialog; the overlay's origin remains unknown. This slice adds no A–Z tick and has no production/native build or deployment claim. The user-facing 8080 preview remained running; no customer plan or screenshot was added to the evidence.
Checkpoint: `project-register-visual-recheck` (selected by Codex); route-isolation follow-up recorded at `proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080/`.

### SC-04 — Calibration, takeoff reconciliation, and evidence exports [pending]

DONE (machine/human): per-sheet calibration, fragmented/duplicate/missing geometry reconciliation, trade classification, quantity provenance and itemized evidence exports; no unsupported quantity promoted to verified.
Maps: AF-01, AF-04, AF-10–AF-15.
Depends on: SC-03.
Commit: —.

#### SC-04a — Bind calibration and metric quantities to the active drawing [verified bounded sub-slice; parent remains open]

DONE (machine): calibration candidate ingestion, manual candidate updates, explicit candidate resolution, calibration locking, and metric drawing reject a candidate whose provenance names another active source document. Takeoff totals withhold imported-source run/sketch quantities when the candidate is foreign, and readiness checks calibrated annotation sheets as well as runs and checks imported page bounds. Sample-source behavior is preserved. Focused suite passes 109/109; TypeScript, production build under a hard 20% aggregate CPU cap, and `git diff --check` pass.
DONE (executed proof): each rejection uses synthetic document IDs. The persisted-candidate selection regression proves the job and current calibration remain unchanged after rejection. No customer drawing or derived model was used.
Files: `src/studio/store.ts`, `src/studio/domain.ts`, `src/studio/takeoffItems.ts`, their three focused test files, `proof/growth/2026-10-18-audit-to-az/steps/SC-04a.md`, and `evidence-sc-04a/`.
Limits: calibration binding relies on the candidate's `documentId`; this slice does not add a source hash/revision field to calibration provenance or prove document-ID immutability. The rotated-PDF calibration → measurement → reload journey (T-01), source-revision display, full takeoff reconciliation, and evidence export acceptance remain open. No A–Z feature row was checked. No native build, deployment or engineering approval is claimed.
Checkpoint: `calibration-source-guard`, commit `5f551a30`. Jev approved accuracy, coverage, actionability and evidence for the exact staged snapshot on 2026-10-18 UTC. The local request hash and receipt are recorded in the step proof.

### SC-05 — Design, site, ground model, services, and slab [pending]

DONE (machine/human): source-backed design continuity, levels/datums, renovation states, design checks, exchange-loss reporting, site survey/setout, earthworks limits, services, external work and foundation/slab sequence.
Maps: AF-03, AF-16–AF-26, AF-40–AF-44.
Depends on: SC-03 and SC-04 where their evidence contracts are shared.
Commit: —.

#### SC-05a — Architect 3D lifecycle colors and element counts [verified bounded display slice; parent remains open]

DONE (source): Architect 3D now shows five distinct lifecycle states—Unassigned, Existing, Demolished, New and Repaired—with an appearance toggle that restores source-material colors. Its compact key reports visible authored-element counts scoped to the selected level/all levels and roof visibility; void openings are excluded and each source element counts once. Selection highlighting and window-glass tint remain intact. No geometry or quantity calculation changes.
DONE (synthetic evidence): fresh focused tests pass 20/20; `npm run typecheck` exits 0; the isolated raw-CDP scenario passes 20/20 operations with zero browser errors. The synthetic project has 5 walls, 3 openings, 1 slab and 1 roof; expected counts are Unassigned 4, Existing 3, Demolished 1, New 1, Repaired 1. Roof visibility updates counts, the appearance toggle restores source colors, framebuffer sampling detects four assigned colors, and the mobile key fits its model panel with a 44px toggle at 390px viewport width. Desktop/mobile screenshots were inspected. Evidence and step record: `proof/growth/2026-10-19-lifecycle-visuals/` and `steps/SC-05a-lifecycle-visuals.md`.
Limits: display-only; it does not create lifecycle evidence, change quantities or geometry, establish source-backed code compliance, or complete a construction/procurement workflow. No A–Z state or checkbox changed; parent SC-05 remains pending. No customer plan/derived geometry, production/native build, or deployment was used or claimed. The user-facing preview on 8080 remained running; the isolated browser runner used a separate temporary preview.
Checkpoint: `architect-lifecycle-colors` (Codex-selected under Daniel's updated naming rule). Jev approved the exact pre-commit source/evidence report; request SHA-256 `d8f6d9b74ca69c700ed9f8b3d0a603041db1684a40674dfeb09eeecdfe07606b`; request and receipt are in `proof/growth/2026-10-19-lifecycle-visuals/`. The local commit SHA is recorded in branch history.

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

#### SC-03e — Project supporting-document register [implementation and synthetic proof complete]

DONE (machine): the versioned job schema constrains imported source hashes, project drawing membership, exact drawing-issue links, explicit evidence relationships and review state. Store writes require the active project ID and revision and fail closed during stale persistence/recovery. The backup regression preserves the register and source bindings. Focused register/model/store/backup tests pass 27/27 and `npm run typecheck` exits 0.
DONE (browser): the isolated synthetic scenario passes 56/56 operations with zero browser errors or cleanup errors. It proves explicit `Needs review` then `Evidence linked` status, a fresh Project B with no Project A records, return/reload of Project A, and a 56px disclosure target with no tablet dialog/register overflow. The Project dialog section is collapsed by default and uses the X-Ray theme tokens.
Files: supporting-document schema, model, store guard, Project dialog UI/styles, focused and backup tests, `scripts/src-test-files.json`, the synthetic scenario, and `steps/SC-03e.md`; selected screenshots and browser result are in `evidence-sc-03e-supporting-documents-r5/`.
Limits: this is operator-entered source metadata and evidence tracking; it does not interpret file contents, determine code compliance, detect plan/code conflicts, or infer currentness. No A–Z row was newly checked and parent SC-03 remains pending. Full `npm run test:src` reports 2,309/2,314 passing; five existing model-walk tests fail because `public/models/fixture/source-building.json` is absent at branch HEAD. The missing fixture was not restored or recreated. No production/native build or deployment is claimed.
Checkpoint: `supporting-documents-project-register`; the exact staged snapshot was reviewed before commit. The commit SHA is recorded in the branch history and completion note.

#### SC-03d follow-up — Project register palette and radio controls [verified]

DONE (machine): register and dialog have no horizontal overflow at 1280×800 and 390×844; the two mode controls retain aligned 18×18px radios, 44px targets and a 10px gap in light and dark themes. Browser errors: zero. The isolated regression passes 1/1.
DONE (human): inspected synthetic-fixture light desktop, mobile and dark desktop captures. The screenshot's dark, vertically displaced register treatment is replaced by the app palette and compact aligned controls.
Files: `src/studio/sourceDrawingRegister.css`, `src/studio/sourceDrawingRegisterLayout.test.ts`, `proof/growth/2026-10-18-audit-to-az/evidence-sc-03d-ui-repair-latest/capture.mjs`, `browser-results.json`, `register-light-desktop.png`, `register-light-mobile.png`, `register-dark-desktop.png`, `source-register-layout-test.log`, `proof/growth/2026-10-18-audit-to-az/steps/SC-03d.md`, and `walkthrough.md`.
Limits: this repairs the Project source register only; it does not identify which checkout produced the screenshot or complete an A–Z acceptance requirement. No customer source was opened or used. No production/native build or deployment is claimed for this CSS UI slice.
Checkpoint: `project-register-theme-radio-fix`, commit `3142feb6`.

#### SC-03f — Project register post-commit visual recheck [verified visual evidence only]

DONE (visual/executed): an isolated synthetic-only run after `3142feb6` passes 16/16 browser operations with zero browser errors and zero cleanup errors. The browser report and run binding record the exact synthetic scenario SHA; the launcher records the same parent scenario path and run ID. A separate source binding shortly before capture and the current checkout at `74505d4a` both record the same four source-file hashes as `3142feb6`; the browser receipt itself does not embed a Git HEAD or source hash, so this corroborates but does not cryptographically bind capture to source. Light desktop and tablet screenshots show compact aligned controls and no dialog/register horizontal overflow; the dark screenshot shows the alternate charcoal/light palette. All three captures were visually inspected.
Evidence binding correction: the run used the parent `synthetic-register.scenario.json` (SHA-256 `2558cc3c…`), as recorded by the browser report and run binding. The launcher records that parent scenario path. The nested `cdp-proof-r2/scenario.json` is a structurally equivalent copy with a different byte hash and was not the run input. The corrected binding records both facts.
Limits: preview stderr records three aborted-request HTTP 500 / `ECONNRESET` traces and a Node `EPIPE`; the log does not establish when or why. The browser report records zero browser errors, and the launcher reports exit 0 and complete cleanup. This isolated 8188 run does not identify the user's screenshot source or prove their active tab changed. No A–Z row was checked; no product-code change was made.
Files: `steps/SC-03f.md`, `proof/growth/2026-10-19-project-register-current/source-binding-cdp-r2.json`, `source-binding-recheck.json`, `synthetic-register.scenario.json`, the redacted browser result, launcher summary, and run-binding summary under `cdp-proof-r2/`, and the three `cdp-proof-r2/register-*.png` captures. The summaries retain hashes of their raw local reports while excluding host identity and machine-specific paths.
Checkpoint: `project-register-postcommit-proof`, commit `b479b123371a828129a4af875911295158cce9b3`. The previous pending-commit wording was stale; the correction is recorded in [SC-03f](steps/SC-03f.md) and the 2026-10-19 reconciliation proof.

#### SC-03g — Assistant active-source identity gate [verified bounded sub-slice; parent remains open]

DONE (machine): assistant work packets capture project-bound active document ID, source SHA-256, selected sheet, readiness and identity validity before saved-task recovery awaits. The intake scope is immutable across snapshot refreshes. Model preparation and edit tools refuse a changed drawing/sheet, same-ID source replacement, loading/unbound source, or legacy packet without the scope. Active-plan, geometry and prepared-room reads verify the exact project/source before and after asynchronous reads; listing assistant attachments remains available while a drawing loads. Source-building renders are bound to the selected drawing/sheet and discarded on source change during capture/provider work. Source-free illustrative drafting remains allowed when the empty-source scope is unchanged.
DONE (tests/build): focused assistant tests pass 52/52; the full source suite passes 2,440/2,440 across seven batches; typecheck, changed-file lint, `npm run build:dev` and `git diff --check` exit 0.
Files: the seven assistant source/test files listed in [SC-03g](steps/SC-03g-assistant-active-source-identity-gate.md), test/build logs in `proof/growth/2026-10-19-assistant-source-identity-gate/`, this ledger and `walkthrough.md`.
Limits: synthetic snapshots and fake render transport only; no live provider/browser journey, production/native build, deployment, engineering/compliance claim, or customer plan/derived geometry. `npm run build` was not used because it invokes database migration; `build:dev` completed. No A–Z row changed; AF-02 and parent SC-03 remain open.
Checkpoint: `assistant-active-source-identity-gate`; Jev review receipt and request are linked from [the SC-03g proof](steps/SC-03g-assistant-active-source-identity-gate.md). Commit is recorded after review.

#### SC-03h — Assistant stale model-preparation scope [verified bounded sub-slice; parent remains open]

DONE (machine): the immutable project, active-document, source-hash, readiness and sheet scope is checked before preparation, again after asynchronous attachment listing, after the durable model checkpoint, and synchronously at the provider handoff. If it changes, preparation is blocked and the task journal records the boundary with `modelRequestSent: false`; the assistant caller does not invoke the provider. Source-free tasks remain supported while their empty-source scope is unchanged.
DONE (tests/build): focused work-packet tests pass 29/29, including project/document/hash/sheet changes at both async boundaries and provider handoff, plus unchanged and source-free success cases. Full `npm run test:src` passes 2,455/2,455 across seven batches; `npm run typecheck`, `npm run build:dev`, and `git diff --check` exit 0.
Files: `src/studio/assistant/workPacket.ts`, `workPacketRuntime.ts`, `useAssistantChat.ts`, `workPacket.test.ts`, [the SC-03h step record](steps/SC-03h-assistant-stale-model-preparation.md), and `proof/growth/2026-10-19-assistant-stale-model-preparation/evidence/`.
Limits: tests use synthetic project snapshots and deferred async operations; no live provider/browser journey or customer document was used. This closes only the model-input freshness race; it does not establish provider correctness, engineering/compliance review, production deployment, or native-build status. No A–Z row changed; AF-02 and parent SC-03 remain open.
Checkpoint: `assistant-preparation-source-scope`, local commit `19dba48915285ab5fd968fdffb58b3a04d27d57b`; Jev precommit receipt: `C:/Users/danie/.codex/reviews/xray-assistant-preparation-source-scope-precommit.receipt.json` (request SHA-256 `7b9a5ca336b10727777566865597c8c5e1b56ad2fe9d882ea523e6e4442133c1`, all five checks approved).

#### SC-04b — Source-revision quantity integrity [verified bounded sub-slice; parent remains open]

DONE (machine): source SHA-256 and document identity are checked alongside the selected calibration candidate, sheet, scale fields, transformed two-point distance and active source bytes. Scale-only calibrations have no point pair that can attest to an affine transform, so the shared validator permits them only with the canonical source-page identity transform. Run, gate, sketch, source-area, construction-run and quantity-surveying results withhold stale, mismatched, inferred, sample, or otherwise unverified values. Assistant failed structured payloads cannot become saved numeric evidence; markup lookup must match both ID and entity type. Focused changed-surface tests pass 166/166; TypeScript, production build, JSON test-manifest validation and `git diff --check` pass.
DONE (executed proof): source identity, byte readiness, revision mismatch, scale drift, transform drift (including scale-only), calibration provenance, stale geometry and entity-type collisions were exercised with synthetic fixtures. Browser/layout proof remains the synthetic SC-03d capture; it is not used as evidence of measurement correctness.
Files: exact code, test and evidence file list in [SC-04b](steps/SC-04b.md); logs and verification summary in `evidence-sc-04b/root-final-20261019/`.
Limits: T-01's upload → rotate → calibrate → measure → reload journey remains unverified. T-10 still lacks an inspected UI jump to the exact source page and region. T-12 still lacks one reviewable UI distinction for manual, model and assistant quantity origin. No A–Z checkbox was ticked, and SC-04 remains open. No engineering, compliance, production deployment or native-build approval is claimed. No customer document was used.
Checkpoint: `source-revision-quantity-integrity`, commit `ce370791`.

#### SC-04c — Takeoff source-region navigation [implementation in progress; browser acceptance open]

DONE (machine, bounded): individual measurement rows now resolve to a source page and geometry region only when the active project, exact document ID and SHA-256, entity type/ID, sheet, readiness, and stored source identity agree. Cached links are re-resolved at click time. The Measure canvas selects each supported entity and focuses the source region through the existing page viewport transform; gates and manually drawn traces now receive visible selection styling. This navigation does not modify measurement or quantity calculations. Source filename and checksum are not displayed in the new UI.
DONE (machine evidence): focused source-link, takeoff, view, and viewport tests pass 51/51; the full source suite passes 2,379/2,379 across six batches; `npm run typecheck`, `npm run build`, and `git diff --check` exit 0. Evidence is under `evidence-sc-04c-source-region/`.
Files: `src/studio/takeoffSourceLink.ts`, its test, `src/studio/TakeoffItemsPanel.tsx`, `src/studio/TakeoffItemsView.tsx` and its test, `src/studio/IsoCanvas.tsx`, `src/studio/Studio.tsx`, `src/studio/store.ts`, `src/styles.css`, `scripts/src-test-files.json`, the T-10 note in `PROFESSIONAL-A-Z-CHECKLIST.md`, regenerated A–Z catalogue/report, this step proof, and its evidence folder.
Limits: live browser interaction and screenshot verification could not run because Work settings disable local browser use. The UI may not be marked visually verified; T-10 remains partial and unchecked. Full six-type page/region browser behavior, successful focus in a live canvas, and responsive layout remain open. No customer drawing, screenshot, or derived model was used. No structural, engineering, code-compliance, deployment, or native-build approval is claimed.
Checkpoint: `takeoff-source-region-links`. Jev approved the exact partial-progress package on 2026-10-19; all four criteria approved. Local receipt: `C:/Users/danie/.codex/reviews/xray-t10-source-region-progress-20261019-r1.receipt.json` (request SHA-256 `9b48db7b74bdf3baa0f6f3af13e2915165423d6e746f5ba63cffa8158332f042`). Approval does not close the visual acceptance gap.

#### SC-04c acceptance closure — T-10 live source-region proof [verified]

DONE (live browser): fresh isolated browser project; one generated three-page PDF; six source links each open their expected page, select the linked entity, return a fresh `focused` result and show the current-revision status. Pixel sampling confirms the orange selected geometry is actually painted for run, gate, area, perimeter, sketch and marker. Zero browser errors; desktop and tablet show no horizontal overflow.
DONE (tests): current focused source-link, takeoff-view and document-viewport tests pass 22/22. Existing SC-04b full source suite, typecheck and production-build evidence covers the unchanged implementation at `evidence-sc-04b/root-final-20261019/`.
DONE (A–Z): T-10 now says `verified` and is checked, bringing the checklist to 7/375 checked. The catalogue retains all 375 rows and 68 profiles; this is one row-specific completion, not closure of SC-04.
Evidence: `evidence-sc-04c-source-region-live-20261019/` (repeatable script, machine report, six entity screenshots, tablet screenshot, focused test log and README).
Limits: T-01's upload → rotate → calibrate → measure → reload journey and T-12's single reviewable distinction between manual, model and assistant quantity origin remain open. No customer files or persisted project state were used; no engineering, compliance, production deployment or native-build approval is claimed.
Checkpoint: `takeoff-source-region-live-proof`.

#### SC-04d — Takeoff evidence CSV [T-13 acceptance verified; parent SC-04 remains open]

DONE (bounded source implementation): the existing summary CSV remains unchanged. A separate evidence CSV contains item-by-sheet and item-total summary records plus one record per active takeoff measurement. Measurement records include item assignment, quantity, unit, entity type/ID, sheet, counted/un-counted status, review reason, and a source page/region only when the current resolver returns a matching entity type, ID and sheet. The export is built from a fresh store snapshot at click time, uses a neutral drawing label and fixed filename, and never serializes source filenames/checksums or invents model-part IDs. Related model-part association is explicitly unavailable.
DONE (synthetic evidence): focused takeoff and view tests pass 42/42; multiple full-precision detail measurements reconcile to the rounded item total; uncounted, unassigned, formula-leading, source-unavailable, sheet-mismatched, no-checksum, neutral-label, and fixed-filename cases are covered. The full source suite passes 2,381/2,381 in six batches; A–Z assessment, crosswalk, and reference-lock tests pass 19/19; typecheck, production build, and `git diff --check` exit 0. Catalogue generation retains 375 requirements and 68 profiles, and the live catalogue endpoint returns HTTP 200 with both IDs unique.
DONE (live browser acceptance): an isolated browser imports only the synthetic SVG, clicks the visible **Download evidence CSV** button, saves the fixed CSV, and reopens it with SheetJS. The item total and detailed measurement both equal 10 m; source filename/checksum are absent, related model-part association is explicitly unavailable, and browser errors are zero. Full report and reproducible journey: `evidence-sc-04d-takeoff-csv/live-download/spreadsheet-reopen-report.json` and `live-download/live-download-and-reopen.mjs`.
Files: `src/studio/takeoffItems.ts`, `src/studio/takeoffItems.test.ts`, `src/studio/TakeoffItemsPanel.tsx`, `src/studio/TakeoffItemsView.tsx`, `src/studio/TakeoffItemsView.test.ts`, `PROFESSIONAL-A-Z-CHECKLIST.md`, `planning/professional-coverage/audit-crosswalk-relations.mjs`, regenerated A–Z catalogue/report, this step proof, and `evidence-sc-04d-takeoff-csv/`.
T-13 is checked for its literal criterion, **“Summary totals reproduce detailed rows with units and rounding.”** The live synthetic export and reopen evidence confirms the item total equals its detail rows with matching units. The broader model-part association remains a separate uncovered AF-13 finding and is not represented by these takeoff source IDs. SC-04 and the audit-to-A–Z goal remain open. No customer source or customer-derived fixture was used; no engineering, compliance, deployment, or native-build approval is claimed.
Checkpoint: `takeoff-evidence-export`.

#### SC-04e — Per-sheet rotation and calibration journey [verified bounded slice; T-01 checked]

DONE (synthetic journey): a generated two-page PDF was rotated before calibration; the selected sheet was calibrated from a labelled 4.00 m dimension, locked, reloaded and measured at 3.999999279 m. The second page kept its independent 0° uncalibrated state.
DONE (checks/browser): focused calibration/store/panel/viewport tests pass 37/37; the A–Z regression suite passes 22/22; typecheck and production build pass. Isolated Fast CDP passes 46/46 with zero browser errors and cleanup errors; the public A–Z T-01 check passes 6/6. Results and visual captures are recorded in [SC-04e](steps/SC-04e.md) and its linked evidence.
T-01 was checked by this bounded acceptance; the evidence changes no other checklist row and does not close SC-04. Limits: synthetic PDF only; distorted scans, native behavior, deployment, engineering adequacy and code compliance are not established.
Checkpoint: `per-sheet-rotation-calibration`, commit `a70954ea9e966a82f7389d0e96a1e051cbe4b08e`.

#### SC-04f — Quantity creation-origin visibility [verified bounded slice; T-12 remains partial]

DONE (implementation): newly created Measure geometry is recorded as manual; assistant trace-tool geometry is recorded as assistant-created. Origin persists with runs, gates, and source annotations. A merged run retains its shared origin, becomes mixed when different recorded origins are combined, and remains unrecorded if any input has no origin. Older saved records are not guessed to be manual.
DONE (UI/export): Takeoff shows origin counts and a per-measurement badge with a short explanation. The separate evidence CSV records quantity origin on detail rows while leaving summary origins blank. Model-linked origin is displayed as a category, but the count remains zero and the UI states that model quantities are excluded until a verified model-part association exists.
DONE (machine evidence): focused measurement, view, assistant-tool and trace tests pass 78/78; `npm run typecheck` and `git diff --check` exit 0.
DONE (live synthetic evidence): isolated raw-CDP desktop/tablet journey passes 14/14 operations with zero browser errors and no cleanup errors. It creates a synthetic SVG and 3 × 10 m measurements (manual, assistant, and a legacy run without origin); the UI shows counts 1/1/1 and model-linked 0. Screenshots show the summary, detail rows, and tablet view. Existing preview PID 30192 at `0.0.0.0:8080` was left untouched and returned HTTP 200; the isolated test used loopback port 8188 and cleaned up. The temporary preview's captured stderr has two aborted-request/ECONNRESET traces with status 500; the cause is unestablished. The separate browser report records no browser errors. The origin push verification log confirms the source checkpoint SHA is the branch tip on `origin`.
Files: the 12 source/test files listed in [SC-04f](steps/SC-04f.md), the exact source patch and verification logs in `evidence-sc-04f-quantity-origin/`, synthetic scenario `scenarios/sc-04f-quantity-origin-r2.json`, and the three `raw-cdp-r4` screenshots/report.
Limits: model-origin association and model-derived quantities are not implemented; T-12 remains partial and unchecked. No A–Z checkbox was changed. Full production/native builds and deployment were not run. Synthetic evidence does not establish correctness for customer drawings, construction quantities, code compliance, or engineering use.
Checkpoint: `quantity-origin-visibility`, commit `e6b50e755946fe04e27c0eaed435f5941c7a1e01`, pushed to `origin/codex/automatic-live-plan-trace-20261017`. Push verification: `evidence-sc-04f-quantity-origin/origin-push-verification.log`. Jev approved the revised exact source/evidence package, including the isolated preview stderr caveat, and the exact post-commit report on 2026-10-19. Receipts: `evidence-sc-04f-quantity-origin/jev-review-receipt-r2.json` (request SHA-256 `3c2202f76f3816a1f3b2d24348937d3bc762001a7f50fa2ea5a39ef7b570d243`) and `jev-review-receipt-r3.json` (request SHA-256 `19ed70e11ad4b5567d408679e4418d87287f7c22b4f927fab41c8274453f2c4b`). Superseded reviews are preserved beside them.

#### SC-04g — Source-bound Takeoff to Model part references [verified bounded slice; T-12 remains partial]

DONE (implementation): an operator can associate a measured Takeoff run with a part from the active project's generated model. The reference is bound to project, document/source hash, model fingerprint/version and part identity. Stale or mismatched references remain visibly stale and are omitted from the evidence CSV; current matching part IDs can be exported. The link does not modify measured quantity or recorded origin.
DONE (checks/browser): 58 focused tests pass; the full source suite passes 2,419/2,419; typecheck and `git diff --check` pass. The isolated synthetic browser journey passes 26/26 with zero browser/cleanup errors and confirms current-ID inclusion, stale-ID omission, and unchanged quantity/origin. The exact evidence details are in [SC-04g](steps/SC-04g.md).
Limits: this is an operator-selected reference, not model-derived quantity creation or independent geometric validation that the chosen part corresponds to the measured run. T-12 remains partial and unchecked. The preview log contains three aborted-request HTTP 500/ECONNRESET traces with unestablished cause; no production/native build, deployment, engineering approval or code-compliance claim is made.
Checkpoint: `takeoff-model-part-links`, commit `61df211cd5e5b6406cca7ce1550f3d69d5384fbd`.

#### SC-01o — Strengthen audit acceptance coverage and verify the live report [verified bounded slice; A–Z assessment unchanged]

DONE (mapping): ten findings now state the missing acceptance details explicitly, including source-sheet calibration gates, fragmented/duplicate/unclassified geometry, confirmed title-block identity, text-versus-geometry evidence, whole-building work-family coverage, quantity origins and assumptions, exact source regions and piece-level counts, a cumulative foundation-up sequence, missing/stale evidence, and privacy-safe desktop/tablet end-to-end proof. The generated scope note derives its denominator from the requirement list rather than a fixed number.
DONE (checks/browser): generation reports 375 A–Z requirements, 68 profiles, 53 actionable findings, 5 positive observations, 58 notes and 109 positional references. Focused tests pass 19/19. Baseline comparison preserves all 375 requirement IDs, titles, acceptance text, assessments, checked flags, assessment text, code and evidence references; current totals remain 10 verified, 98 partial, 234 gap, 19 dependency-blocked, 1 failed and 13 not-assessed. Isolated browser journey passes 36/36 with zero browser errors; it verifies search, category, industry and state filters, reset, the expanded crosswalk, AF-28 wording, and tablet layout. The isolated preview log contains three aborted-request HTTP 500/ECONNRESET traces with unestablished cause.
Limits: the crosswalk is a scope map, not implementation proof. Its 61 uncovered acceptance gaps and 29 actionable findings without direct A–Z links remain open. No A–Z checkbox/status was changed. The current 375-row A–Z excludes `XRAY.EXT.001` (legacy alias F-15); older 376-row notes are historical and need reconciliation. No customer plan, production/native build, deployment, engineering approval or construction-code compliance review was used or claimed.
Proof: `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/SC-01o.md` and the linked final browser artifacts. Source checkpoint `ea04012397cf52a362e1227fd69fe593d1f29ab2` (`audit-crosswalk-acceptance-coverage`); proof/handover checkpoint is separate. Neither checkpoint was pushed.

#### SC-01p — Reconcile historical A–Z count snapshots [verified documentation-only slice; no A–Z state changes]

DONE (documentation): historical entries that called an earlier 376-target/11-verified snapshot “current” now identify it as a dated snapshot. The records preserve the old counts and evidence while clarifying the current 375-row A–Z denominator and separately tracked `XRAY.EXT.001` extension.
DONE (checks/browser): current catalogue reconciliation records 375 requirements across 28 categories and 68 industry profiles, with 10 verified/checked, 98 partial, 234 gap, 19 dependency-blocked, 1 failed, 13 not-assessed and 0 in-progress. The focused crosswalk tests pass 14/14 and the documentation diff check passes. The isolated browser journey passes 21/21 operations with zero browser errors across desktop 1280×800 and tablet 1024×768; default count, exact ID search, IND-39 profile filter, verified filter, reset, and tablet overflow were checked. Captures were visually inspected. The browser runner reports `sourceTreeClean: false`; no clean-tree binding is claimed.
LIMITS: this reconciles historical wording only. It changes no A–Z acceptance, state or checkbox and implements no mapped capability. The current crosswalk still has 61 uncovered acceptance gaps and 29 actionable findings without a direct A–Z link. No customer source, production/native build, deployment, engineering approval or construction-code compliance review was used or claimed.
Files: `COMPLETE-CHECKLIST.md`, this ledger, `steps/SC-01b.md`, `steps/SC-01d.md`, `steps/SC-01p.md`, `snapshot-reconciliation-current-counts.txt`, focused test/diff logs, browser summary/scenario, and the three inspected screenshot captures under `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/`.
Checkpoint: `az-snapshot-reconciliation` on `codex/automatic-live-plan-trace-20261017`; no A–Z row was checked or reassessed.

#### Current Takeoff crosswalk and checklist wording [reconciled]

The SC-04d and SC-04f entries above describe their historical checkpoint states, when model-part references were unavailable. SC-04g adds a narrow operator-confirmed reference; it does not derive model quantities or independently validate geometric correspondence. T-13 remains checked only for its literal summary/detail/unit/rounding criterion. Per SC-01l, geometric correspondence is a separate post-audit product gap, not AF-13's source-audit gap; T-12 remains partial and unchecked. No checkbox changed in this wording reconciliation.

#### SC-04h — Source-line overlap review [bounded contribution; T-08 remains partial]

DONE (implementation): positive-length collinear overlap is reviewed only for assigned run/sketch length measurements on the same active project, exact non-sample source revision, sheet, and length item. Unresolved pairs and incomplete scans stay out of relied-upon totals; the operator records whether both lines are distinct or excludes one. Decisions bind to project/source/sheet/item/geometry identity. Summary and evidence CSVs disclose held/excluded results.
DONE (machine verification): focused tests pass 60/60; repository and source suite totals 2,700 passed, 0 failed, 2 skipped; typecheck, development build, A–Z crosswalk 12/12 and diff check pass. Exact records: [SC-04h proof](steps/SC-04h.md) and `evidence-sc-04h-overlap-review/`.
Limits: no fresh browser visual proof; T-08 stays partial and unchecked. Area/count overlap, cross-view reconciliation and broader duplicate patterns remain open. No customer source was used and no engineering/compliance conclusion is claimed.
Checkpoint: `source-line-overlap-review`, commit `4cdfbf8775db1dee4b071f0f0f5b8af37b83c5b0`; post-commit Jev receipt `C:/Users/danie/.codex/reviews/sc-04h-overlap-review-postcommit-r2-20261019.receipt.json`.

#### SC-03i — Assistant active-source tool scope [verified bounded sub-slice; AF-02 and SC-03 remain open]

DONE (implementation): assistant work packets preserve the intake project's active document, byte hash, readiness, and selected sheet through preparation, permission, and tool execution. Source-free illustrative drafting and independent project attachments remain available.
DONE (machine evidence): focused work-packet tests 34/34; source suite 2,460/2,460; typecheck, changed-file lint, development build, and diff check passed. Proof: [SC-03i step](steps/SC-03i-assistant-active-source-tool-scope.md) and `proof/growth/2026-10-19-assistant-active-source-tool-gate/evidence/`.
Limits: synthetic snapshot/deferred-promise proof only; no live provider, customer source, browser journey, or professional sign-off. AF-02 and SC-03 remain open; no A–Z checkbox changed. This ledger entry reconciles an already committed slice omitted from the index.
Checkpoint: `assistant-active-source-tool-scope`, commit `baaf3973221a7b15a264cf40e0a8cdf2584d125c`.

#### SC-03j — Assistant source-result scope boundary [verified bounded sub-slice; AF-02 and SC-03 remain open]

DONE (implementation): a final synchronous scope check runs at handler dispatch. Source scope is rechecked after the handler and after the result receipt persists. A pre-dispatch refusal is journaled as not executed; if source scope changes while a result receipt is being saved, the true result is preserved with a stale-scope event, the packet is blocked, and the result is withheld from the current assistant turn. These checks compare source scope only, allowing a successful edit to advance design revision without being mislabeled as a source change.
DONE (machine evidence): focused tests 51/51; full `npm run test:src` totals 2,483 passed, 0 failed, 0 skipped across seven batches; typecheck, changed-file lint, `npm run build:dev`, and diff check exit 0. Proof: [SC-03j step](steps/SC-03j-assistant-result-scope-boundary.md) and `evidence-sc-03j-source-result-race/`.
Limits: controlled synthetic tests only; no live provider/browser concurrency or customer source. The separate `manage_source_sheet` expected-revision binding remains open. No A–Z checkbox changed.
Checkpoint: `assistant-source-result-scope`, commit `2ab480c947daacc2de4b6b76e90e57e9595b0f90`; Jev approved the staged slice. Receipt: `C:/Users/danie/.codex/reviews/sc-03j-assistant-source-result-scope-20261019-r2.receipt.json`.

#### SC-03k — Assistant sheet action source identity and lock [verified bounded sub-slice; AF-02 and SC-03 remain open]

DONE (implementation): the source sheet read returns its import timestamp alongside source hash, document ID, page count and lifecycle revision. The assistant rename/archive/recover tool requires those read-back tokens, takes the same source-key exclusive Web Lock as the Sheets pane, and revalidates project, source identity and lifecycle revision inside the lock before saving the shared sidecar. It refuses without Web Locks and notifies the UI only after the guarded save.
DONE (machine evidence): focused assistant/workbench tests 41/41; full source suite 2,496/2,496 across seven batches; typecheck, changed-file ESLint, `npm run build:dev`, generated-context check and diff check exit 0. Exact outputs and source diff: [SC-03k proof](steps/SC-03k-assistant-sheet-source-lock.md) and `evidence-sc-03k-assistant-sheet-lock/`.
Limits: synthetic projects and controlled lock tests only; no live provider, real cross-tab browser journey, customer source, professional review or deployment. AF-02 and parent SC-03 remain open. No A–Z checkbox changed. Build advisories for one ineffective dynamic import and large chunks remain outside this slice.
Checkpoint: `assistant-source-sheet-identity-lock`.

#### SC-03l — Exact-source revision work inventory [verified bounded slice; parent remains open]

DONE (implementation): each registered issue now has a read-only **Source-linked work** inventory for exact-hash calibration candidates, runs, gates, source annotations, assigned measurements, model-part links, overlap reviews, and supporting-document references. Saved workspaces with a source-hash mismatch are excluded; counts are not inferred from filenames, current issue selection, or workspace location. Changing the current issue does not move evidence or recalculate quantities.
DONE (machine evidence): focused tests 5/5; full source suite 2,501/2,501 across seven batches; typecheck, changed-file ESLint, development build, and diff check exit 0. Preview route returned HTTP 200. Exact records: [SC-03l proof](../2026-10-19-source-revision-inventory/SC-03l.md) and its evidence folder.
Limits: no interactive visual browser acceptance was available; this inventory is not a geometry or quantity comparison. Synthetic projects only; no customer source, live provider, professional review, production/native build, or deployment. No A–Z checkbox changed. SC-03 and AF-06 remain open; T-09 quantity comparison remains separate.
Checkpoint: `source-revision-evidence-inventory`.

#### SC-01q — Strict audit-to-A–Z match scope [bounded crosswalk slice]

DONE (mapping): direct means the full A–Z acceptance materially covers the full finding. AF-04, AF-11, and AF-35 now retain adjacent rows as related scope and preserve full missing acceptance as uncovered. No A–Z assessment state or checkbox changed.
DONE (verification): generator retains 375 requirements and 68 profiles; the focused suite passes 15/15 before and after commit; post-commit Fast CDP passes 20/20 with zero browser/cleanup errors at desktop and tablet. Report totals: 85 direct links, 339 related links, 62 uncovered acceptance gaps. Browser proof is scoped to the report; the shared checkout is dirty and no full-source clean-tree bind is claimed. Preview stderr logged five aborted `ECONNRESET` requests with HTTP 500 during run/cleanup and a Node `DEP0190` warning; cause is unestablished, so no clean server-log claim is made.
Limits: 32 of 53 actionable audit findings still have no direct A–Z link. Mapping does not prove product implementation. No customer source, production/native build, deployment, engineering, or construction-code compliance approval is claimed.
Proof: [SC-01q](proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/SC-01q.md) and its scenario, logs, and pre/post-commit browser captures under `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/`.
Checkpoint: `az-crosswalk-acceptance-scope`, source commit `22d47567699324681162b75547a5a7502bb1e64e`; local only, not pushed.

#### SC-01r — Filter-aware audit crosswalk references [verified bounded slice]

DONE (implementation): audit crosswalk anchors now enter the existing filter-aware reference handler. A report link clears a conflicting category or assessment-state filter, navigates to the exact A–Z row, records its URL/history state, and keeps the selected industry profile intact. The generator and generated report changed together; a source-level regression check covers both workflow and audit-report link selectors.
DONE (verification): focused report/crosswalk checks pass 21/21; the audit reference lock checks all 110 references with no mismatch. Post-commit Fast CDP passes 34/34 operations against source commit `1784418370579bbb95f312b07d05e65b84d3d7c3`, with zero browser or cleanup errors. The journey tests category-filter and status-filter recovery, target visibility, selected IND-39 scope retention, URL/history state, default counts, crosswalk expansion, search, reset, and a 390×844 mobile viewport. Captures and machine evidence are under [SC-01r proof](../2026-10-20-audit-crosswalk-acceptance/steps/SC-01r.md) and `proof/growth/2026-10-20-audit-crosswalk-acceptance/steps/sc-01r-current-head-r6-postcommit/`.
LIMITS: scope/navigation only; the crosswalk remains a map, not implementation proof. A–Z remains at 375 requirements / 68 profiles / 10 checked rows; no requirement status or checkbox changed. The browser runner reports `sourceTreeClean: false` because unrelated work remains in the shared checkout; no production/deployment or code-compliance claim is made. No customer plan or project source was used.
Checkpoint: `audit-crosswalk-reference-navigation`, source commit `1784418370579bbb95f312b07d05e65b84d3d7c3`; proof ledger entry and captured run evidence are committed separately.
