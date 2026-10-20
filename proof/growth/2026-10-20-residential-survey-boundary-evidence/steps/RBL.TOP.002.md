# RBL.TOP.002 — Survey evidence intake (partial)

Status: **in progress**. This commit adds source-bound survey metadata intake and review holds. It does not complete survey, ground model, or setout acceptance, and does not change any A–Z checkoff.

## Behavior in this slice

- Captures the survey type, parcel label, issuer, date/revision, exact source page/region, horizontal CRS and units, vertical datum/benchmark, stated accuracies, coverage, and limitations.
- Records the active project ID and exact imported source document ID/name/SHA-256. Missing, changed, or cross-project sources remain withheld or on hold.
- Keeps every recorded survey entry unreviewed until a qualified person validates the actual source and applicability.
- Does not derive coordinates, transform a CRS, generate terrain/boundary geometry, compute cut/fill or quantities, place a building, or authorize setout/foundation work.
- Uses only a synthetic survey sheet in browser verification; no customer document or customer drawing is included.

## Changed implementation

- `planning/industry-work/workflows.mjs` and `planning/industry-work/workflows.test.mjs` add the RBL.TOP.002 stable control inventory, source reference, and fail-closed A–Z evidence state.
- `src/studio/industries/residential-building/surveyEvidence.ts` and `.test.ts` define and verify the strict source-bound, unreviewed intake and review hold.
- `src/studio/industries/residential-building/residentialBuildingForm.ts` preserves old project drafts with an empty default survey section.
- `src/studio/industries/residential-building/ResidentialSurveyEvidencePanel.tsx`, `ResidentialBuildingDraftPanel.tsx`, `IndustryDraftWorkbench.tsx`, and `industryDrafts.css` wire the intake into the residential workflow.
- `public/industry-coverage/workflows.json` and `index.html` are regenerated from the current registry (revision `99950e12748040cf`; 77 topics and 68 profiles). They keep `RBL.TOP.002` pending and `aZCheckAllowed: false`.

## Pre-commit verification

- Focused source tests: **50 passed, 0 failed, 0 skipped** — `source-tests-r2.log` (exit code `0`).
- `npm run typecheck`: passed — `typecheck-r2.log` (exit code `0`).
- `npm run build`: passed — `build-r1.log` (exit code `0`). The build's database migration step was skipped because `DATABASE_URL` is not set; the build itself completed successfully.
- Scoped ESLint: **0 errors, 4 existing warnings** in `planning/industry-work/workflows.mjs` — `scoped-lint-r3.log` (exit code `0`).
- Fast CDP browser scenario: **50/50 operations passed**, zero browser errors; desktop/tablet, record/hold, project-bound save/reload, and cross-project withholding are covered in `interactive-desktop-r3/browser-results.json`. Two canceled idempotent pricing-provider status GETs were explicitly allowed for the workspace pane unmount; no other cancellation was allowed.
- The pre-commit browser run used commit `25ea10d61393bdeb4b381ce6fce760693901af83`; post-commit browser proof is still required before closing this slice.

## Post-commit verification

- Feature checkpoint: `790807590bae6678e295460cb0624ec11bf36e9e` (`checkpoint: rbl-survey-evidence-intake-20261020`).
- Fast CDP browser scenario on the committed revision: **50/50 operations passed**, **0 browser errors**, desktop and 1024×768 tablet. The run used an isolated preview on port 8083 and closed it afterward; the user's 8080 preview remained running.
- Browser result: `interactive-postcommit-r1/browser-results.json`; the report binds the run to the feature commit above. It reports a dirty source tree because unrelated shared ledger/proof files and historical untracked proof files remain in this checkout. No uncommitted app source files remained at the time of this browser pass.
- Two expected cancellations were observed for the idempotent pricing-provider status GET on workspace pane unmount, within the scenario's explicit allowance; no browser errors or other cancellations were reported.
- Post-commit visual captures, all using synthetic input: `interactive-postcommit-r1/survey-filled-hold-desktop.png`, `survey-recorded-hold-desktop.png`, `survey-restored-desktop.png`, and `survey-tablet.png`. SHA-256 values are recorded in the run's `sha256-manifest.json`.
- The four screenshots were visually inspected after the run. Desktop recording shows the source-bound record held for review; restored state has no prior project survey record; tablet shows the hold and record list without horizontal overflow.
- Screenshot SHA-256 values:
  - `survey-filled-hold-desktop.png`: `e60dc7e01012944a26d283b7afdfd71bfa48ea09c3b29cab54d2365a42ab079a`
  - `survey-recorded-hold-desktop.png`: `e9d951d39991ac993d9fa83eaaf407ca017a8bf1073bf15d7363b29896255115`
  - `survey-restored-desktop.png`: `04d1646eeed2c3cf6580c4b36d4193788bad2595843f24e4284589886d25ebb0`
  - `survey-tablet.png`: `0c156b1e0f5f96f6f3c0c8b5d52a15db20159f8cccc9626eef1d390cff8ce3a3`

The code checkpoint and this post-commit proof are committed separately. `RBL.TOP.002` remains in progress and its A–Z checkoff remains false.

## Visual evidence

Synthetic-only screenshots from `interactive-desktop-r3/`:

| State | SHA-256 |
| --- | --- |
| `survey-filled-hold-desktop.png` | `4df6b7197b83ceb1f3f30202545195289f1a67ab732e4b21a1829e39821c8df5` |
| `survey-recorded-hold-desktop.png` | `b789927a11638f06f8619f1b9e7cd7503a7370641a7fba72ce476ea1a79f3e1a` |
| `survey-restored-desktop.png` | `7fb02419dcd3655c7645e3e043d1c11acad67f1b81bf858a293db98aeeca8421` |
| `survey-tablet.png` | `dc5a78e88ad6eb89a5ac58a80d8f746f5aef2474d0ff644d464ecd84277a3f78` |

## Remaining work

Full RBL.TOP.002 remains open until source validation, cadastral/boundary and vertical datum interpretation, terrain/ground model, cut/fill, building position, and setout are implemented and verified. No A–Z row may be checked from this metadata-intake slice alone.
