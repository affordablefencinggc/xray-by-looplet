# X-Ray Engine finish-line map

**4 December 2026 | Local integration baseline `2025f4beb` | Last register change `464fdc6f3` (wave 152)**

The register has **102 of 375 requirements verified**. Of the 227 requirements in the owner's launch categories, **126 remain open**. Windows release sign-off is a separate decision. Its closeout ledger records 18 of 20 steps done and identifies the two pending steps below. The 18 November date came from the September plan. The seven days ending 4 December added zero verified rows, so the countdown gives no current finish date. [Register](PROFESSIONAL-A-Z-CHECKLIST.md) · [Launch scope](scripts/register-status.mjs) · [Closeout ledger](XRAY-PRODUCTION-CLOSEOUT-LEDGER.md) · [September plan](FINISH-LINE.md)

## One-module work queue

Only one module is open for implementation. The planner may map one module ahead. [Open the module checklist and current handoff](MODULE-TODO.md)

| Assignment | What passes to the next person |
| --- | --- |
| Implementer | Pick one observable outcome for the active module. Give the cleaner/checker the revision and the command that should prove it. |
| Planner | Map the next module's entry point and acceptance cases. Leave implementation queued. |
| Cleaner/checker | Check the diff for unrelated changes and run the acceptance case. Send failures to the repairer with the input, expected result and actual result. |
| Repairer | Fix the failure and send the revision back to the same checker. The checker reruns the reproduction and regression checks. |
| Local shipper | After the independent recheck passes, commit locally and record the branch, commit, test result and remaining work. The lead handles implementation and local shipping in this team. |

**P-09 is the current module.** Its latest local shipment fixed the test handoff. The checker found 18 missing suite registrations. The repairer supplied the manifest patch, and the checker matched all 645 registered paths to the files on disk. The isolated candidate ran the standard source suite with both the manifest and cancellation inventory patches applied. All 17 batches finished: **6,649 passed, zero failed, one skipped**. The tested commit is `f41198539`, available in t1 on `feature/p09-checked-candidate-dec04`. Shared integration remains with the chief. P-09 stays partial. [Run receipt](proof/growth/2026-12-04-p09-stock-run/result.json) · [Integration patches](proof/growth/2026-12-04-p09-local-integration/README.md)

**P-10 is mapped one ahead.** In Daniel's fresh session, run `node proof/growth/2026-12-04-p10-response-body-cancel/verify.mjs` in t3 at `e46bac129`. Check cancellation before headers, cancellation during the response body, and a fully received malformed response. The first two cases should allow a manual retry with a fresh request ID. The malformed response should disable retry. These cases remain queued.

## Starting point for the OpenRouter continuation

The first map is at `c8a5ac2fd` and the coordination snapshot is at `2025f4beb`. The continuation checked the CSV export and the recorded reload and shutdown evidence. The scope-freeze export, Windows test runner and written backlog already have September proof. The CSV comparison found three differences in **what a row must demonstrate**. C-13 differs on plotted output, D-14 on restoring a named view of the original page, and T-10 on visibly highlighting linked geometry and confirming its source revision. All 375 row IDs, titles, states, checkboxes and assessment texts agree. Generating again from the baseline catalogue carries the same three differences into the public report. [September proof](proof/growth/2026-09-24-v1-scope-freeze/README.md) · [Backlog](POST-V1-BACKLOG.md) · [Coverage generator](planning/professional-coverage/generate.mjs)

| Register state | Shared register | If the chief accepts the eight structural updates |
|---|---:|---:|
| Verified | 102 | 102 |
| Partial | 107 | 115 |
| Gap | 146 | 138 |
| Dependency-blocked | 19 | 19 |
| Failed | 1 | 1 |
| **Total** | **375** | **375** |

## Structural worksheets on the local feature branch

Open **Estimate > Industry worksheets > Structural** and choose a **Structural worksheet**. Seven study screens address eight register rows. The modal screen also checks the selected asset against the capabilities of its solver. Each row is proposed for partial status. Qualified review and the remaining engineering scope are recorded with each proposal.

| Row | What can now be exercised | Row evidence |
|---|---|---|
| S-05 | Inspect the period, natural and damped frequencies and shape of each mode of a one- or two-storey shear building. Trace an optional response-spectrum lookup to a supplied table and damping. | [Modal study](proof/growth/2026-12-04-s05-modal-study/steps/S-05.md) |
| S-06 | Compare the supplied demand and capacity for a named steel member, load case and method revision. Inspect the governing check and ties for hot-rolled and cold-formed steel. | [Steel benchmarks](proof/growth/2026-12-04-s06-steel-member/steps/S-06.md) |
| S-07 | Trace reinforced and prestressed member inputs, service and detailing limits, and effective prestress to named records and revisions. | [Concrete records](proof/growth/2026-12-04-s07-concrete-check/steps/S-07.md) |
| S-08 | Inspect the declared timber, masonry or composite method, issuer, revision, condition and limitations alongside a supplied-capacity comparison. | [Material methods](proof/growth/2026-12-04-s08-material-method/steps/S-08.md) |
| S-09 | Bind a sourced connection, base-plate or anchor force to one current project member and load case. A change to the reviewed schedule invalidates its link. | [Connection records](proof/growth/2026-12-04-s09-connection-demand/steps/S-09.md) |
| S-10 | Check spread-footing bearing, equal-share pile loads and whole-foundation settlement against a specified report and the current reviewed project load. | [Foundation records](proof/growth/2026-12-04-s10-foundation-interaction/steps/S-10.md) |
| S-11 | Compare the water pressure on either side of a named point, stage by stage. Each result retains its datum, groundwater observations, units and revisions. | [Staged pressures](proof/growth/2026-12-04-s11-retaining-stages/steps/S-11.md) |
| S-12 | See the solver's explicit refusal for a bridge, tank, tower or unrecognised asset before any modal result can be produced. Specialty-asset solvers remain open. | [Asset scope](proof/growth/2026-12-04-structural-studies/steps/S-12.md) |

On the integrated product, 6,566 source tests passed and one was skipped. All 144 focused structural tests passed. The seven study results and the bridge refusal reopened on desktop, phone and tablet. The two four-row handoffs contain the remaining scope for each row. [Combined gates and screenshots](proof/growth/2026-12-04-structural-studies/steps/SC-02-integrated.md) | [Proposed register text](proof/growth/2026-12-04-structural-register-audit/REGISTER-TEXT.md)

### The three existing partial structural rows

The 11 November work order assigns S-02, S-03 and S-13 after S-05 through S-12. Three workers completed this next increment on the local branch `feature/structural-milestone-two-dec04`. These rows already carry partial status, so their proposals add evidence without changing the counts above. OpenCode owns the remaining structural gap S-04. [Work order](codex-work/CODEX-HANDOVER-2026-11-09.md) | [Three proposed assessments](proof/growth/2026-12-04-structural-milestone-two-register/REGISTER-TEXT.md)

| Row | What changed in the Structural worksheet |
| --- | --- |
| S-02 | A catalogue section keeps its original value, design unit, revision and table location. The synthetic 10.000 lb/ft selection reached the existing member schedule as 14.882 kg/m and produced 29.764 kg over 2 m. |
| S-03 | Each applied force and member weight retains its own source and revision. Case totals of 3 kN and -1 kN gave 2.8 kN with the two supplied factors. |
| S-13 | The comparison binds manually transcribed marks to an issued drawing and its file hash. The schedule and drawing both counted 12 bars. One mark matched, one differed in count, diameter and length, and two appeared on just one side. |

On the combined milestone-two source, **6,588 tests passed, one was skipped and zero failed**. All 166 focused structural tests passed. Each study reopened on desktop, phone and tablet. Each device read the same issued PDF before and after reopening. [Gates, browser evidence and remaining limitations](proof/growth/2026-12-04-structural-milestone-two/steps/SC-01-integrated.md)

### Procurement research and the next priced line

**P-02 stays partial.** The Estimate form now accepts a location and displays the submitted country, location, supplier and finish time. In the Brisbane fixture, an older server returned two links. The updated form displayed only supplier A. With the proposed adapter change and a one-link limit, the server returned A even when supplier B came first. The chief owns the adapter change and its X-14 re-proof. Live supplier availability remains unverified. [Estimate results and device evidence](proof/growth/2026-12-04-p02-supplier-region/steps/P-02.md) · [Proposed adapter change](proof/growth/2026-12-04-p02-supplier-region/chief-adapter.patch)

**P-04 stays partial.** Two requests can accept the same catalogue row. In the proposed worksheet integration, East and West each kept their own request and match IDs after reopening. Each of the three-unit lines totalled AUD 36.00. When a new revision raised the unit rate, the matched line kept AUD 36.00 and an ordinary neighbouring line updated to AUD 54.00. The chief must coordinate the worksheet schema rollout. An older reader preserves the saved bytes but blocks the price book if it contains a new linked line. Order linkage remains open. [Accepted-match evidence](proof/growth/2026-12-04-p04-priced-line/steps/P-04.md)

**P-05 stays partial.** The typed-rate form now records optional pack size, stock or lead time, and delivery terms. Changing only a term creates a new price-book revision. In the three-unit AUD 12.50 fixture, the line stayed AUD 37.50 and its earlier revision kept the original terms. Blank terms preserve the old source bytes. Use the updated writer for new terms. The version immediately before this change can reuse a same-price revision without comparing those terms. The earliest typed-rate reader blocks a book containing new terms and preserves its bytes. The worksheet-card display still needs the chief's change. Customer quote printing remains open. [Typed-rate evidence](proof/growth/2026-12-04-p05-typed-rate/steps/P-05.md)

**P-09 stays partial.** Two workers competed for the same two credits in PostgreSQL 17.11. One reached the synthetic supplier. After the database and both workers restarted, the earlier request ID still returned 409 and a new ID returned 429. A separate rejected-result test recorded all 7 credits reported by the supplier and refused the next request. Missing usage keeps the original hold. Windows Credential Locker storage/rotation and pre-reservation tenant authorization (51/51 focused tests, PGlite ledger unchanged and zero supplier calls on cross-tenant/unauthenticated/fail-closed requests) are now proved locally. Shared chief integration and live provider billing reconciliation remain open. [Budget and restart evidence](proof/growth/2026-12-04-p09-provider-budget/steps/P-09.md) · [Windows proof](proof/growth/2026-12-04-p09-windows-vault/steps/P-09.md) · [Tenant auth proof](proof/growth/2026-12-05-p09-tenant-auth/steps/P-09.md)

**P-10 local cancellation and retry passed (6/6 steps).** Running `node proof/growth/2026-12-04-p10-response-body-cancel/verify.mjs` reproduced the `after-headers` bug on `710ef5084` (`invalid-response`, retry disabled). Repairing `PricingResearchPanel.tsx` so aborts during `response.json()` rethrow `abort.signal.reason` brought all three cases (`before-headers`, `after-headers`, `malformed`) green (`exit 0`) with 14/14 pricing tests passing. Live provider cancellation remains pending live credentials. [P-10 proof](proof/growth/2026-12-04-p10-response-body-cancel/steps/P-10.md) · [Fixed receipt](proof/growth/2026-12-04-p10-response-body-cancel/fixed-result.json)

Q-13, installed-app verification, is the failed row. The other tracked states have zero rows. The older file `finish-line/ACTIONS.csv` records a different process. It contains 20 completed sections and four halted attempts. On the baseline its first record is joined to the header. The separate root recovery ledger covers engine provenance and local tooling. [Action history](finish-line/ACTIONS.csv) · [Recovery ledger](LEDGER.md) · [Recovery scope](FINISH-RECOVERY.md)

## Local checkpoints delivered on 4 December

| Work | Result on the private feature branch | Evidence |
|---|---|---|
| A–Z export | `node scripts/register-status.mjs --check-export` identifies all three divergent acceptance sentences. A three-line catalogue correction run through the normal generator in a separate checkout brought all 375 rows into agreement. Applying it to integration belongs to the coverage owner. | [Command and regression checks](proof/growth/2026-12-04-register-export-parity/steps/REG-01.md) · [Regeneration and patch](proof/growth/2026-12-04-register-export-parity/steps/REG-02.md) |
| Action history | One newline restored the nine-column header. All 24 historical action records retain their original bytes. The writer now handles missing final newlines and quoted or multiline fields. Ten checks passed. | [Byte comparison and test results](proof/growth/2026-12-04-finish-line-action-log/steps/ACTION-01.md) |
| Fencing hardware | The source bill-of-materials command returned the complete expected bill for the synthetic 2,000 mm gate. Models 1 mm narrower and 1 mm wider were both refused. In the four related suites, 50 tests passed and one Windows symlink test was skipped. | [Fixture, expected failures and test results](proof/growth/2026-12-04-finish-line-fencing/steps/SC-03-gate-fit.md) |
| Development reload | Three isolated desktop sessions loaded the empty Drawings workspace. All six desktop reloads reached readiness in 769–872 ms. Standalone phone and tablet also reached readiness. Both simultaneous device frames showed the second-window notice after the audit tool's top-level emulation was turned off. The diagnostic retained the default-frame bootstrap errors and the blocked external font request and exited 1. | [Measurements and screenshots by device](proof/growth/2026-12-04-finish-line-reload-diagnostic/steps/SC-09.md) |

On combined code commit `b10e553af`, TypeScript and the local production web build passed. The stock source suite passed on retry with **6,496 passed, one skipped**. Its first run exceeded one timing limit (1,553 ms against 1,500 ms). With five CPUs visible under the same 20% aggregate cap, the same test took 409 ms. The 58 planning and tooling tests passed. The strict proof-expiry gate found all 25 verified package rows and all 77 other ticked rows current. [Combined gates and logs](proof/growth/2026-12-04-finish-line-gates/steps/GATE-01.md)

## What remains for the Windows finish line

| September release condition | Latest evidence in the checkout | Evidence needed to close it |
|---|---|---|
| All 20 production closeout steps | The master table marks 18 done, including QS SC-09 and HVAC SC-12/13/14. SC-18 and SC-20 are pending. | Signed packaging for SC-18 and acceptance of the same release candidate for SC-20. [Closeout ledger](XRAY-PRODUCTION-CLOSEOUT-LEDGER.md) |
| Signed installed application passes DAY-01 through DAY-08 | The ledger records eight journeys on an executable whose packaging record says `NotSigned`. Q-13 is failed, Z-02 is gap and Z-03 is partial. | A qualified, identified candidate, signed artifacts and the approved installed-upgrade and daily-use runs at 1024 x 768 and 768 x 1024. [Recovery gates 3 to 7](FINISH-RECOVERY.md) |
| Clean shutdown after activity | The September DANS1 record has ten test-copy closes within five seconds and zero forced closes. Its verifier now stops at the absent `native/all-workloads.json`. The local closeout also records ten closes on its own executable. | Ten timed closes after activity on the identified release candidate with an isolated profile, retained workload evidence and cleanup records. [DANS1 verifier](proof/growth/2026-09-24-stability/verify.mjs) · [Local closeout](V1-FINISH-TODO.md) |
| Verified-build pointer identifies the accepted artifact | The pointer names `8e14ac427997`, a September package. | Advance the pointer after the actual signed build passes its gates. Keep its executable and installer identities together with the results. [Build pointer](LATEST-VERIFIED-BUILD.md) |
| Fence-to-quote journey on a real job | Bay division and level stock nesting have recorded passes. The fencing ledger records hardware mapping and explicitly leaves a mismatched gate unpriced. Four of its six steps remain open. | A reviewed slope/product schedule, a fitting gate and hardware rates, repair/site evidence and the real-job walkthrough on the accepted build. Customer material stays project-bound. [Fencing ledger](FENCING-IMPROVEMENTS-TODO.md) |
| All in-scope work evidenced or explicitly deferred | The September freeze records 192 deferred checkbox lines. Later launch decisions include construction, structural, services and electrical work. Workspace recovery, assistant acceptance and live provider benchmarking have their own open items. | Use the relevant row's current contract and proof. Close the remaining workspace, assistant and release journeys on the required targets. [Scope freeze](proof/growth/2026-09-24-v1-scope-freeze/README.md) · [Daily work](DAY-TO-DAY-TODO.md) · [Assistant](ASSISTANT-MCP-TODO.md) · [Materials benchmark](AI-MATERIALS-TODO.md) |

The DANS1 record also reports 135/135 development reload operations and 46/46 HVAC operations in each environment. The original reload stall was never reproduced in that campaign. The next distinguishing measurement on a timeout is the hydration marker, document readiness and pending or failed module requests at the deadline. Signing, installation over the normal profile and release have separate authority in the recovery plan. Neither the certificate order status nor a replacement release date is established by these files. [Reload measurement](proof/growth/2026-09-20-sc09-room-roof/steps/SC09RR-RELOAD-11.md) · [Recovery plan](FINISH-RECOVERY.md)

## Application tree and acceptance boundaries

The baseline contains **65,228 tracked paths**. Of these, 61,709 are under `proof/`. The source count includes tests. File count alone gives no measure of feature readiness. [Tree census and reproduction](proof/growth/2026-12-04-finish-line-map/steps/SC-01-map.md)

| Tree | Entry point and downstream dependency |
|---|---|
| Web routes and studio | The root route mounts workspace startup, CAD sheets, linework and Studio. Of 1,631 paths under `src/`, 1,529 belong to `src/studio/`. The architect, persistence, construction, pricing and assistant subtrees serve the drawing, save/reopen, takeoff and quote journeys. [Home route](src/routes/index.tsx) · [Studio](src/studio/Studio.tsx) |
| Discipline tools | `src/studio/industries/` contains construction, electrical, fire, HVAC, plumbing, quantity surveying, residential building, roofing and structural modules. Each has its own scope and acceptance rows. [Workbench](src/studio/industries/IndustryDraftWorkbench.tsx) · [Industry specifications](planning/industry-specs) |
| Server and providers | The API routes use `src/lib/` modules for plan tracing, pricing research, materials, voice and assistant calls. The server middleware, migrations and Supabase files support the relevant runtime and storage paths. Real-service proof requires the corresponding configured workflow. [API routes](src/routes) · [Server modules](src/lib) · [Middleware](server/middleware) |
| Native host and engines | `src-tauri/` enters through Rust. `engine/` contains the native host, CAD converter, Python implementation, server and fixtures. Browser success leaves bundled-engine identity, native invocation and installed acceptance to the native gates. [Desktop entry](src-tauri/src/main.rs) · [Engine tree](engine) · [Qualification plan](QUALIFICATION-COLLECTION-PLAN.md) |
| CAD, assets and reference material | `cad/` contains the fence takeoff scripts. `public/` serves application assets and coverage exports. `showcase/`, `research/`, `attachments/` and `downloads/` hold examples or inputs with their own provenance. A customer's drawing stays with its project. [CAD](cad) · [Coverage export](public/industry-coverage/requirements.csv) · [Project privacy rules](AGENTS.project.md) |
| Planning, testing and evidence | `planning/`, `contracts/`, `scripts/` and `codex-work/` define requirements, gates and assignments. `proof/`, `screenshots/`, `output/` and `artifacts/` hold evidence from particular builds. `finish-line/`, `.ledger/`, the October coordination snapshot, repository-root records and editor/agent/CI configuration have different dates and owners. [Planning](planning) · [Proof expiry](scripts/proof-expiry.mjs) · [Recorded handover](codex-work/CODEX-HANDOVER-2026-11-09.md) |

## Parallel work and local checkpoints

The November engineering handover allows up to **three Codex implementation sessions**, each with its own clone, branch and claimed paths. OpenCode has separate assignments. Six earlier claims were still on the shared board at the start of this run. Recheck ownership before scheduling another writer. The chief owns the register and generated coverage, and heavy gates run one at a time. [November work order](codex-work/CODEX-HANDOVER-2026-11-09.md) · [Coordination rules](CLAUDE.md) · [Board tool](scripts/coord/board.mjs)

The first continuation used three workers concurrently for the export comparison, action history and reload diagnostic. The next two checkpoints combined four structural rows apiece. Three workers then covered S-02, S-03 and S-13 in parallel while the coordinator connected them to Studio. Each workstream committed to private feature branches before integration.

| Independent work | Starting evidence | Next decision or checkpoint |
|---|---|---|
| Coverage and history | The read-only export check, the corrected trial, and the repaired action log are available locally above. | Apply the reviewed catalogue correction in the coverage-owner checkout and regenerate. A passing check there closes the export discrepancy. |
| Development stability | Current-source blank-workspace opens and reloads are measured above. The archived 135-operation scenario seeds local storage and makes saved edits to a populated project. | A separately scoped writable synthetic run can replay that scenario with the timeout measurements. Native close acceptance requires the identified candidate and retained workload evidence. |
| Chief review of existing proof | Three local branch tips contain six proposed row ticks. Their merge bases and exact tips are listed below. | Re-run the candidate journeys on the intended tree and apply individual register decisions. F-13 has three outstanding browser cases. |
| Structural and later disciplines | The local structural branches cover S-05 through S-12 and extend S-02, S-03 and S-13. The procurement handoffs cover P-02, P-04, P-05 and P-09. | The chief integrates the pending procurement patches. Daniel will reopen P-10 in a fresh session under the 4 December order in `C:/repos/xray-coordination/CODEX-COMMS.md`, Part 2. |
| Release and business evidence | The build pointer, signing gate and real-job fencing evidence each have a specified owner or input. | Bind an eligible release candidate and its qualification results before signed-install work. Collect authorised price and site inputs for the fence journey. |

| Local proof branch | Tip / common baseline with this integration | Register decision awaiting chief review |
|---|---|---|
| `feature/oc-u01-q05` in `xray-engine-oc-a` | `f6907cba6850` / `464fdc6f3` | U-01, Q-05 and Z-11 proposed. F-13 stays partial. |
| `feature/proof-r14-r09-tick-1111` in `xray-engine-w-assistant` | `a85df493a026` / `bcc4fc12c` | R-09 and R-14 proposed. |
| `feature/proof-d11-review-1110` in `xray-engine-w-plan` | `2e16ab0be5cd` / `bcc4fc12c` | D-11 proposed. |

Wave 41 already landed C-02. Wave 43 merged I-08/I-14/I-04. Wave 48 verified I-08. Reopening these as pending merges would duplicate completed work. For new product rows the local checkpoints are H0 for code and red/green tests, H1 for the proof package and chief register decision, and H2 for commit-pinned verification. [Git and branch checks](proof/growth/2026-12-04-finish-line-map/steps/SC-01-map.md) · [Row workflow](CLAUDE.md)
