# X-Ray by Looplet — master take-over handover

**Snapshot date:** 21 October 2026
**Purpose:** one authoritative handover for a successor to finish the app without
losing work, claiming unsupported capability, or mixing projects and customer
material.

This is a snapshot, not a substitute for a fresh Git status. The shared working
tree was already dirty when this file was written. Read it, then inspect the
live checkout before editing.

## 1. Exact take-over point

**Canonical checkout**

~~~
C:\repos\xray-engine
~~~

**Canonical branch**

~~~
codex/automatic-live-plan-trace-20261017
~~~

**Last committed baseline at this snapshot**

~~~
7039dc9ea17a5819239c76da432a4a209261680d
feat(rbl): add RBL.TOP.003 site establishment evidence hold register
~~~

Use this exact PowerShell block. Do not type `cd Set-Location ...`: use one
command or the other.

~~~powershell
Set-Location -LiteralPath 'C:\repos\xray-engine'

$expectedBranch = 'codex/automatic-live-plan-trace-20261017'
$currentBranch = git branch --show-current
Write-Host "Current branch: $currentBranch"

git rev-parse HEAD
git log -1 --oneline
git status --porcelain=v2 --branch --untracked-files=no
git diff --name-only
git diff --cached --name-only
~~~

If the branch differs, inspect its status first. Only when a switch cannot
carry or overwrite somebody else's work:

~~~powershell
git switch --no-guess codex/automatic-live-plan-trace-20261017
~~~

## 2. Required reading order

1. [AGENTS.md](AGENTS.md) and [AGENTS.project.md](AGENTS.project.md).
2. [HANDOVER-2026-10-21-RBL-EXCAVATION.md](HANDOVER-2026-10-21-RBL-EXCAVATION.md),
   the latest committed Residential Building slice.
3. [HANDOVER-2026-10-20.md](HANDOVER-2026-10-20.md), especially project
   isolation and the Live Assistant rail architecture.
4. [HANDOVER-TAKEOVER-20261020-CURRENT.md](HANDOVER-TAKEOVER-20261020-CURRENT.md).
5. [XRAY-LIVE-DELIVERY-TODO.md](XRAY-LIVE-DELIVERY-TODO.md), active planning
   context only; it is currently untracked.
6. [PROFESSIONAL-A-Z-CHECKLIST.md](PROFESSIONAL-A-Z-CHECKLIST.md), the
   row-level acceptance truth.
7. [XRAY-FEATURE-ACCEPTANCE-CROSSWALK.md](XRAY-FEATURE-ACCEPTANCE-CROSSWALK.md)
   and [walkthrough.md](walkthrough.md).
8. [proof/growth/2026-10-18-audit-to-az/LEDGER.md](proof/growth/2026-10-18-audit-to-az/LEDGER.md),
   [planning/professional-coverage/catalogue.mjs](planning/professional-coverage/catalogue.mjs),
   [planning/professional-coverage/audit-crosswalk.mjs](planning/professional-coverage/audit-crosswalk.mjs),
   and [planning/professional-coverage/audit-crosswalk-relations.mjs](planning/professional-coverage/audit-crosswalk-relations.mjs).

Older handovers are history, not current proof. Resolve conflicts in favour of
the current working tree, current row-level checklist and newer evidence.

## 3. Honest completion state

The A–Z catalogue has **375 requirements**, **28 categories**, and
**68 industry profiles**. The defensible whole-app state is:

| State | Count | Meaning |
|---|---:|---|
| Verified and checked | **10 / 375 (2.7%)** | Exact acceptance criteria have recorded evidence. |
| Partial | 98 | A real but bounded implementation exists. |
| Gap | 234 | Required behaviour is absent or inadequate. |
| Dependency-blocked | 19 | External or architectural dependency prevents assessment. |
| Failed | 1 | `Q-13`, installed-app verification. |
| Not assessed | 13 | Row-specific current proof is missing. |
| In progress | 0 | No row may be promoted now. |

The ten verified rows are:

~~~
B-01  Create and name projects
B-07  Archive and restore projects
B-10  Backup integrity preview
D-02  Sheet names and numbers
D-09  Drawing revisions and supersession
Q-03  Screenshot and code-diff proof
T-01  Scale calibration per sheet
T-09  Revision quantity comparison
T-10  Measurement source links
T-13  Reconciliation and audit exports
~~~

`XRAY.EXT.001` (formerly `F-15`) is a separate extension register outside the
375-row denominator. A visible industry selector, demo panel, screen, old proof
folder, rendered index, ZIP, partial viewer or historical test is not a
completion claim.

Do not call the product complete, production-ready, 100%, release-ready,
engineering-certified, code-compliant or a supported solution for all
industries.

## 4. Product direction

The current product focus is **Residential Building Code**, spanning decks
through low-rise buildings. It is an evidence-first document, takeoff and
staged construction-visualisation workspace.

Build in this order:

~~~
project and source identity
  → site / survey / boundary / set-out evidence
  → excavation, levels and earthworks
  → underground services where applicable
  → foundations and concrete slab
  → vertical framing
  → enclosure and roof
  → services
  → insulation and lining
  → fitout
  → external works
  → review, evidence and handover
~~~

Every visible construction stage must:

- bind to the active project, active source document, source revision and
  source identity;
- label source-stated, user-entered, inferred, assumed, unresolved and HOLD
  status distinctly;
- assign each visible part an ID, count, stage, evidence class and source
  reference;
- visibly follow the previous stage instead of placing unexplained colour
  objects;
- display missing prerequisites rather than invent geometry, quantities,
  engineering, compliance or approvals.

Generated wireframes, framing, slabs, roofs, images and presentation models
are not engineering designs, construction releases, certified takeoffs,
approved SWMS, verified service locations, code compliance conclusions, or
complete houses merely because they render.

## 5. Non-negotiable integrity boundaries

### Project and source isolation

Project, user, source document, source revision, plan, model, render, camera,
assistant draft/attachment, panel restore state, export, industry state and
settings must be scoped. A different project's data must never appear as
fallback content.

The source guards introduced around `865f69a2` are useful code, not complete
journey proof. Before claiming isolation, run a synthetic Project A / Project B
browser journey that changes project while all of these are active or pending:

- model/viewer and camera;
- assistant draft, attachment, voice, render and work-packet state;
- stored top-row layout and panel restoration;
- source, measurement and CAD highlights;
- exports/downloads and backup/restore;
- Design and industry workspaces;
- source revision changes and asynchronous requests.

Prove stale state is discarded, withheld or visibly held.

### Live Assistant rail

The assistant uses a `document.body` portal while its dock geometry comes from
the current workspace right rail. The recurring central overlay occurs when a
stale rail seam is reused while a nested surface mounts.

The intended repair in `d7c9230e` is:

1. clear dock attributes and seam variables before measurement;
2. require current pane, nested scope and a valid current right-rail box to
   agree;
3. remain non-docked while a new surface mounts;
4. dock only after valid geometry exists for the current workspace.

Any change to `LiveAssistant`, `WorkspaceRails`, `SettingsRail`,
`AdjustableTopRow`, Design, floor planning, inspector rails or persisted panel
geometry must rerun the assistant rail focused tests and the
Source-annotations-to-Architectural-workspace transition matrix. Inspect
desktop/tablet screenshots. No assistant seam, divider, chat panel or resize
handle may render through the main canvas. Do not use a global absolute left
position as a workaround.

### Privacy and standards

- Never put customer plans, addresses, uploaded documents, customer-derived
  models or project geometry in public assets, demos, coverage screens,
  screenshots or external-review requests.
- Use synthetic fixtures for browser checks and visual proof.
- Historic proof collections have mixed provenance; review before reuse,
  publication, archival or deletion.
- Code references must be current, local, user-uploadable or clearly sourced.
  Small clickable/collapsible references must show source and currency.
- A rule-book record, supplier guide or construction default is not legal,
  NCC, engineering or certification approval.

## 6. Latest committed functional slices

The current committed head is `7039dc9e`:

~~~
RBL.TOP.003 / RBL.STG.007
feat(rbl): add RBL.TOP.003 site establishment evidence hold register
~~~

It follows the `fe746eda` excavation-evidence HOLD checkpoint
(`RBL.TOP.003 / RBL.STG.009`) and adds a separate, project-scoped
site-establishment and set-out evidence register.

`7039dc9e` records only a current project-document SHA-256 reference or
declared reference, plus operator-entered pointers for access/egress,
fencing/signage, erosion and sediment control, clearing/demolition, isolation
and hazards, temporary works, facilities, survey control/datum dependencies,
responsible party, verification, approvals, inspections and unresolved
conditions. Survey-control and datum entries are pointers only. They do not
bind a footprint, level, coordinate, offset or geometry, and they do not
discharge `RBL.STG.006` set-out evidence.

The stage is permanently **HOLD** for missing, changed, foreign or incomplete
evidence. It never sets out a building or derives coordinates, offsets, levels,
geometry, quantities, clearances, sequencing, engineering, approvals,
inspections, release or project completion. No A–Z checkbox changed.

Committed implementation and synthetic screenshots include:

~~~
src/studio/industries/residential-building/ResidentialSiteEstablishmentEvidencePanel.tsx
src/studio/industries/residential-building/siteEstablishmentEvidence.ts
src/studio/industries/residential-building/siteEstablishmentEvidence.test.ts
screenshots/industry-rbl-site-establishment-evidence-hold-desktop.png
screenshots/industry-rbl-site-establishment-evidence-hold-mobile.png
HANDOVER-2026-10-21-RBL-EXCAVATION.md
~~~

Recorded verification for `7039dc9e`:

- 29 focused Residential evidence checks passed.
- `npm run test:src` passed **2,686 / 2,686**, including the previously
  environment-blocked `sourceDrawingRegisterLayout` Playwright test.
- Industry-topic proof passed **33 / 33**.
- TypeScript, scoped ESLint, production build and `git diff --check` passed.
- Fast CDP r2 passed **49 / 49** desktop/mobile operations with zero browser
  errors and zero cleanup errors.

These are checkpoint evidence, not a permanent guarantee. The successor must
re-run the relevant tests and current desktop/tablet proof after any change.
The current target devices are tablet, laptop and desktop; historical mobile
proof must not be used to claim current device coverage.

## 7. Current dirty-tree boundary — preserve it

The primary branch is **108 commits ahead** of its GitHub tracking branch at
this snapshot. The Site Establishment evidence slice is now committed; no
uncommitted Residential source is part of this handover. No files were staged
immediately after that checkpoint.

Current observed tracked modifications are separate recovery/proof work:

~~~
LEDGER.json
LEDGER.md
proof/master-plan.json
~~~

Current observed non-proof untracked paths:

~~~
0
eng.traineddata
XRAY-LIVE-DELIVERY-TODO.md
~~~

There are more than **3,200** additional untracked status entries, overwhelmingly
under `proof/growth/`. Treat that collection as historic mixed-provenance
diagnostics, browser captures and build logs. Do not bulk-stage, regenerate,
publish, delete, archive or clean it without a separate provenance and privacy
review.

`LEDGER.json`, `LEDGER.md` and `proof/master-plan.json` are separate
recovery/proof work. Do not stage, restore, regenerate, delete or overwrite
them during a product feature slice.

`XRAY-LIVE-DELIVERY-TODO.md` remains useful untracked planning context. The
root `0`, `eng.traineddata` and historic proof collection need separate source,
privacy and ownership review before normal feature commits.

## 8. Git hygiene and worktrees

Registered worktrees at snapshot:

| Checkout | Branch | `HEAD` | Handling |
|---|---|---|---|
| `C:\repos\xray-engine` | `codex/automatic-live-plan-trace-20261017` | `7039dc9e` | Canonical take-over location. |
| `C:\Users\danie\Documents\Codex\2026-10-03\qu\work\az-web-bundle-r2\xray-scene-render-claude` | `claude/scene-render-3js-20261017` | `e9de1bfd` | Preserve as separate Claude history. |

The branches share merge base `df750711a62ba90efd9e7cda4ef5de5c9fdce9df`,
with approximately 152 codex-only and 42 Claude-only commits at audit time.
Do not automatically merge, rebase, delete, archive or move the Claude
worktree. Its cleanliness is not established by this handover.

Remotes:

| Remote | Location |
|---|---|
| `github` | `https://github.com/affordablefencinggc/xray-by-looplet-claude-work.git` |
| `origin` | `C:\Users\danie\Documents\Codex\2026-09-29\ple\work\mirrors\xray-by-looplet.git` |

Never run these in the primary checkout:

~~~powershell
git add .
git add -A
git commit -a
git clean -fd
git clean -fdx
git reset --hard
git restore .
git rebase
git merge claude/scene-render-3js-20261017
git pull
git push --force
git gc
git prune
~~~

Use explicit paths only:

~~~powershell
git status --short --untracked-files=no
git diff --check

git add -- `
  'src/path/owned-by-this-topic.ts' `
  'src/path/owned-by-this-topic.test.ts' `
  'proof/growth/current-topic/steps/current-step.md' `
  'screenshots/industry-current-topic-desktop.png'

git diff --cached --check
git diff --cached --name-status
git commit -m 'checkpoint: meaningful-topic-name-YYYYMMDD'
~~~

If a wrong file is staged, remove it from the index without changing its
working-tree content:

~~~powershell
git restore --staged -- 'unrelated/path'
~~~

Do not push, pull, merge remote history or publish the 106 local commits until
history is deliberately reviewed. When an independently verified checkpoint is
ready for ordinary publishing:

~~~powershell
git push github HEAD:refs/heads/codex/automatic-live-plan-trace-20261017
~~~

## 9. Architecture map

| Area | Primary implementation |
|---|---|
| Router | `src/router.tsx` |
| Document shell | `src/routes/__root.tsx` |
| Main route | `src/routes/index.tsx` |
| Construction/floor route | `src/routes/floor-lab.tsx` |
| Main workspace | `src/studio/Studio.tsx` |
| Global state | `src/studio/store.ts` |
| Left/right rails and assistant seam | `src/studio/WorkspaceRails.tsx` |
| Project startup/persistence | `src/studio/WorkspaceStartup.tsx`, `src/studio/persistence/` |
| Source drawings/sheets | `ProjectLibrary.tsx`, `SourceDrawingRegister.tsx`, `SheetManager.tsx`, `ProjectPlanSwitcher.tsx` |
| PDF/DXF/IFC, calibration/tracing | `CadSheetProvider.tsx`, `LineworkProvider.tsx`, `documents.ts`, `calibration.ts`, `tracing.ts` |
| Measurement/takeoff | `TakeoffItemsPanel.tsx`, `SourceTakeoffPanel.tsx`, `CadEngineQuantities.tsx` |
| Source-linked 3D | `SourceBuildingViewer.tsx`, `SourceModelViewer.tsx`, `LiveWireframeViewer.tsx`, `sourceBuilding.ts` |
| Assistant | `LiveAssistant.tsx`, `liveAssistantState.ts`, `assistant/`, `assistantRailMode.ts` |
| Settings/top rows | `SettingsRail.tsx`, `AdjustableTopRow.tsx`, `railLayout.ts` |
| Industry workbench | `src/studio/industries/IndustryDraftWorkbench.tsx`, `IndustryDraftHost.tsx` |
| Residential | `src/studio/industries/residential-building/` |
| Other partial industries | `roofing/`, `hvac/`, `quantity-surveying/` |
| A–Z coverage | `public/industry-coverage/index.html`, `public/industry-coverage/catalogue.json`, `planning/professional-coverage/` |
| Server routes | `src/routes/api.*.ts` |
| Python engine | `engine/python/xray/` |

Main workspace panes: Overview, Sheets, Measure, Sketch, Components, Model,
Render, Review, Cost and Proof.

Important Python modules:

| Module | Role |
|---|---|
| `plan_trace.py` | Source plan tracing. |
| `presentation_model.py` | Source-symbol presentation model. |
| `source_wireframe.py` | 2D source-wireframe extraction. |
| `source_building.py` | Source building schema/model. |
| `wall_frame.py`, `wall_framing_protocol.py` | Framing output and protocol. |
| `packs_residential.py` | Residential component packs. |
| `wardoo_building.py` | Curated historic generator, never automatic new-plan reconstruction. |

## 10. Delivery sequence

### Phase 0 — stabilise the shared baseline

1. Stop conflicting writers and establish ownership of current dirty source.
2. Preserve ledger/proof artefacts and untracked collections; do not bulk clean.
3. Restore the configured Playwright Chromium dependency, rerun the failing
   source test, then `npm run test:src`.
4. Capture fresh Fast CDP desktop/tablet proof.
5. Rerun the assistant rail transition matrix and the synthetic Project A/B
   isolation journey.
6. If source/test configuration changes, make a narrow baseline/proof-recovery
   checkpoint before expanding features.

### Phase 1 — source and project isolation

Complete Project A / Project B isolation across model/viewer/camera, assistant
work, stored top rows, source/measurement highlights, exports, restore,
Design, industry workspaces, revisions and pending requests. Commit only the
evidence slice. Promote an A–Z row only after its exact acceptance passes.

### Phase 2 — Residential Building ground-up pilot

1. `RBL.TOP.002`: survey, boundary, elevation and set-out evidence.
2. `RBL.TOP.003 / RBL.STG.009`: site establishment/excavation. The committed
   record is HOLD-only; finish the active site-establishment slice without
   inventing earthworks.
3. `RBL.TOP.004 / RBL.STG.008`: underground services, retaining safety and
   location/release boundaries.
4. `AF-44`: foundations and slab; only source-supported geometry, with
   inferred thicknesses/recesses/reinforcement/footings/penetrations labelled.
5. `AF-45`: framing. Show chalk-line/set-out before timber. Add plates, ribbon
   plate, studs, noggings, lintels, jack studs, bracing, rods and strapping
   only when source/rule/evidence supports them. Presentation defaults are not
   structural certification.
6. `AF-46` onward: enclosure, roof, services, linings, fitout, external works,
   review/handover. Preserve prior-stage evidence; never fall back to a generic
   or another-project model.

### Phase 3 — industry by industry

After the Residential pilot is evidence-bound and usable:

1. choose one industry;
2. allocate its own letter/number namespace and controls;
3. map each feature to a source/data contract, A–Z row, test, browser scenario,
   screenshot and checkpoint;
4. complete its minimum working-day scenario;
5. only then describe it as supported or begin the next industry.

### Phase 4 — A–Z closure order

1. lifecycle, privacy and cross-project isolation;
2. source/sheet/revision/calibration integrity;
3. review/proof/export integrity;
4. source-linked construction sequence;
5. estimating/pricing after quantities/evidence;
6. account/organisation/sharing after a chosen auth/storage architecture;
7. installed desktop, clean machine, offline/interruption and release
   acceptance last.

## 11. Required completion protocol

For each topic, including a UI repair:

1. Check branch, staged/dirty lists and active writers.
2. Give it one industry/topic/stage ID and exact A–Z acceptance criteria.
3. Establish a bounded file list and source/data contract.
4. Preserve project/source/revision/privacy boundaries.
5. Implement only that scope and focused source/isolation tests.
6. Run typecheck, relevant tests and `git diff --check`.
7. Browser-check every relevant visible control with Fast CDP using synthetic
   or approved public fixtures.
8. Inspect desktop/tablet screenshots for layout, rail position, overflow,
   console errors, stale state and evidence visibility.
9. Write a named proof record under the campaign `steps/` directory.
10. Run a build if the changed surface can affect production.
11. Stage exact reviewed paths, inspect the staged diff and commit the topic.
12. Only then update the linked A–Z/crosswalk row if its stated acceptance is
    actually proven.
13. Obtain the required reviewer gate before giving substantive user-facing
    plans, recommendations or completion claims.

Current target devices are tablet, laptop and desktop PCs. Preserve historical
phone proof; do not use new phone proof to claim current device coverage.

Useful commands:

~~~powershell
npm run typecheck
node --experimental-strip-types --test <explicit-focused-test-files>
npm run test:src
npm test
npm run build:dev
npm run build
git diff --check
~~~

`npm run test:src` uses `scripts/run-src-tests.mjs` to split source tests into
40-file batches, avoiding the Windows command-line length limit. `npm run build`
includes database migration, so run it only after source stabilises.

Try the configured shared browser cache before installing anything:

~~~powershell
$env:PLAYWRIGHT_BROWSERS_PATH = 'C:\Users\danie\AppData\Local\ms-playwright'
npm run test:src
~~~

Use Fast CDP for product browser proof. See
[scripts/browser-checks/README.md](scripts/browser-checks/README.md).

The Site Establishment checkpoint ran temporary local browser proof and cleaned
its task-owned process afterwards. Treat any visible browser tab as potentially
stale. Identify a process owner before stopping or replacing it, and do not
claim the app is live until a current HTTP check and browser scenario pass.

## 12. Review gate

`AGENTS.md` requires a fresh Jev review before substantive plans,
recommendations, directions or completion claims. Preserve the exact content
hash, evidence, model, timestamp, verdicts and receipt. Jev credentials were
unavailable while this snapshot was prepared, so this handover carries **no
Jev approval claim**. Restore that process or keep the claim pending.

Never submit customer/private material for external review. Do not query an
unchanged answer repeatedly for a preferred verdict. Tests, browser proof,
builds and the actual staged commit remain the primary execution evidence.

## 13. Copy-paste successor prompt

~~~text
You are taking over X-Ray by Looplet. Work only in C:\repos\xray-engine on
branch codex/automatic-live-plan-trace-20261017.

Read MASTER-HANDOVER-2026-10-21.md, AGENTS.md, AGENTS.project.md and
HANDOVER-2026-10-21-RBL-EXCAVATION.md first. Run a fresh Git status. Preserve
all pre-existing dirty work. Do not reset, clean, rebase, pull, bulk-stage,
force-push, delete proof, or merge the Claude branch.

The current committed baseline is 7039dc9e: RBL.TOP.003 / RBL.STG.007 site
establishment evidence HOLD, following fe746eda's RBL.STG.009 excavation
evidence HOLD. Both record only project/source-bound evidence and must never
invent geometry, quantities, engineering, approvals, releases or completion.
The next Residential slice must remain source-bound and establish its own
evidence, proof and commit before any A–Z promotion.

Honest app completion is 10/375 A–Z requirements verified (2.7%). Do not claim
broad completion, industry support, compliance, engineering validity or full
project isolation without new evidence.

First stabilise the baseline: identify active writers, restore Playwright
Chromium, prove the broad source suite, run the assistant rail transition
matrix and perform a synthetic Project A/B isolation journey. Then finish
Residential Building in evidence-bound order: survey/set-out → excavation →
underground services → foundations/slab → framing → enclosure/roof → services
→ linings → fitout → external works → review/handover.

Every topic needs an industry/stage ID, project/source/revision binding,
focused tests, Fast CDP proof for all relevant controls, inspected synthetic
desktop/tablet screenshots, a named proof-step record, explicit-path commit,
and only then an A–Z update if exact acceptance is proven. Never let a project,
document, revision, industry, user, setting, model, camera or assistant state
appear as fallback content for another scope.

Use synthetic fixtures. Never expose customer plans, addresses, geometry or
imagery in demo/public proof. Follow AGENTS.md's Jev review rule before
substantive user-facing plans, recommendations or completion claims.
~~~

## 14. Stop and investigate when

- the working tree changes while ownership is being established;
- a proposed commit includes an unowned ledger, proof or generated file;
- the assistant renders through the main canvas or uses a stale seam;
- a Project A document/model/asset appears under Project B;
- customer/private material enters a fixture, screenshot, public asset or
  external review;
- an A–Z row would be ticked before its proof commit;
- a visual needs to invent structural, service, survey, code or engineering
  facts;
- a broad test is made to pass by skipping, weakening or deleting a failure.

Preserve evidence, reduce scope, establish the missing contract and prove the
smaller change. That is the safe path to completing the app without losing the
substantial recovery work already present.
