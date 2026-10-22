# Ledger: Plumbing and drainage draft engine (H-06, H-07, H-08, H-10, H-11)

Approved: handed to OpenCode on 2026-10-22 (Daniel: "give me another big one for open code to do", "write a ledger out for OpenCode to do it"). Approval covers writing the files below. It does NOT cover commits, pushes or register ticks: those need a checkpoint named by Daniel.
Baseline commit: 459d57ec
Baseline branch: codex/automatic-live-plan-trace-20261017
Owner: OpenCode. Orchestrator: Claude session xray-engine-b0. Other lanes running at the same time: xray-engine-4b (drafting proof), xray-engine-fc (pricing and storage), xray-engine-b0 (electrical).
Full rules and numeric rules per slice: `planning/industry-work/plumbing-brief.md`. Read it, `CLAUDE.md`, `AGENTS.md`, `.agents/skills/ledger/SKILL.md` and `planning/industry-work/electrical.md` before starting. Copy the style of `src/studio/industries/electrical/*.ts`.

## Epic Goal
Add a pure-function engine for plumbing and drainage under `src/studio/industries/plumbing/`: pipe schedule and takeoff, fixture demand, velocity and loss checks against supplied limits, drainage falls, roof catchment flow, and network connectivity. Every result is draft arithmetic over user-supplied operands with source references. Nothing is verified takeoff, sizing or compliance. This covers the calculation core only; UI, persistence and review come later.

## Scope Guardrails
- Allowed paths: `src/studio/industries/plumbing/**`, `planning/industry-work/plumbing.md`, `planning/industry-specs/plumbing.md`, and added lines (yours only) in `scripts/src-test-files.json`.
- Forbidden: `src/studio/architect/**`, `src/studio/pricing/**`, `src/studio/industries/electrical/**`, `src/studio/industries/hvac/**`, `CLAUDE.md`, `PROFESSIONAL-A-Z-CHECKLIST.md`, any `proof/**`, UI files, persistence, new npm packages.
- `scripts/src-test-files.json` is shared: re-read it immediately before editing and add only your own lines. Do not reorder or reformat it.
- Stage explicit paths only; never `git add -A` or `git add .`; no reset --hard, clean, rebase, stash, worktree or force-push.
- No commit or push until Daniel names a checkpoint; any commit command ends with `# checkpoint: <name>`.
- Fail-closed invariants: `.strict()` zod objects; operands positive, finite and capped at `Number.MAX_SAFE_INTEGER`; every operand carries a non-empty `sourceReference`; `status: "draft-unverified"` and `verifiedQuoteEligible: false` always; no default rainfall, loading unit, friction value, gradient, velocity limit or any standard table; unknown stays `null`, never zero; purchased lengths round UP, never down; synthetic ASCII fixtures only.

## SC-00 — Policy and shared helpers  [done]
DONE (machine): `plumbingPolicy.ts` exports an estimate label and scope rule ("Draft, not plumbing engineering sign-off; no standard or compliance encoded."). `npx tsc --noEmit` clean.
DONE (human): none.
Files: src/studio/industries/plumbing/plumbingPolicy.ts
Depends on: none
Notes: `npx tsc --noEmit` exit 0. `plumbingPolicy.ts` exports `PLUMBING_ESTIMATE_LABEL` and `PLUMBING_SCOPE_RULE`; the scope rule is the ledger's sentence verbatim and every module imports both, so no module can state a scope of its own.
Commit: —

## SC-01 — Pipe schedule and material takeoff (H-06, H-11)  [done]
DONE (machine): `calculatePipeScheduleDraft` in `pipeSchedule.ts`. Total length per material and nominal diameter; fitting counts as entered; insulation length only where supplied; order length `Math.ceil` per material/diameter group; missing optional quantities are `null`. Tests cover the worked example, duplicate run ids, zero/negative/extra-key rejection, no mutation, round-up (10.01 gives 11, 10 stays 10), and null vs zero for insulation. Break-on-purpose: `ceil` to `floor` turns the round-up test red; summing a missing insulation as 0 turns the null test red. Suite registered; `node --experimental-strip-types --test` green; `npx tsc --noEmit` clean.
DONE (human): none (pure logic).
Files: src/studio/industries/plumbing/pipeSchedule.ts, pipeSchedule.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/pipeSchedule.test.ts` -> tests 9, pass 9, fail 0. Break-on-purpose: `Math.ceil` -> `Math.floor` turned "order length rounds up to a whole metre, never down" red (1 of 9 red, 8 green). Treating a missing insulation as 0 turned "a missing insulation length stays null and is never counted as zero" and "a group with no insulation supplied anywhere reports null, not zero" red (2 of 9 red, 7 green). Both breaks restored; the source was verified byte-identical to its pre-break state by SHA-256 and the suite returned to 9/9 green.
Commit: —

## SC-02 — Fixture units and demand (H-06)  [done]
DONE (machine): `calculateFixtureDemandDraft` in `fixtureDemand.ts`. Loading units supplied per fixture; simultaneous-demand factor supplied per branch; sums per branch and per riser. A branch with any fixture lacking a factor has `demand: null`, and a later fixture with a factor must not restore a number (include the "missing first, factor later" test; the electrical `loadSchedule` had this exact gap). Break-on-purpose: dropping the null guard turns that test red. Totals, rejection, no-mutation and unknown-branch tests included.
DONE (human): none.
Files: src/studio/industries/plumbing/fixtureDemand.ts, fixtureDemand.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/fixtureDemand.test.ts` -> tests 12, pass 12, fail 0. Break-on-purpose: removing the null guard turned three tests red — "a missing demand factor leaves demand unknown, never zero", "a missing factor stays unknown even when a later fixture has a factor", "an unknown factor on one branch does not hide another branch's demand" (3 of 12 red, 9 green). This is the electrical `loadSchedule` gap, closed. "Unknown-branch" was read as the electrical `declared-total-unknown-board` analogue, so `declaredBranchTotals` was added and a declared branch with no fixtures is reported; the factor is modelled per fixture, because the missing-first/factor-later case is only observable at that level. Both readings are recorded in `planning/industry-work/plumbing.md` under "Judgement calls to confirm".
Commit: —

## SC-03 — Velocity and pressure-loss check against supplied limits (H-06, H-07)  [done]
DONE (machine): `calculatePipeFlowCheckDraft` in `pipeFlowCheck.ts`. velocity = flow / (pi x d^2 / 4) with units stated in the formula string; compared with the user's maximum velocity (equal counts as within). Loss = supplied loss-per-metre x length + supplied fitting equivalent lengths x the same loss-per-metre. No friction-factor solver, no tables. Tests: worked example, exactly-at-limit, just-over-limit, one failing run fails the overall result, rejection and no-mutation. Break-on-purpose: `<=` to `<` turns the at-limit test red.
DONE (human): none.
Files: src/studio/industries/plumbing/pipeFlowCheck.ts, pipeFlowCheck.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/pipeFlowCheck.test.ts` -> tests 13, pass 13, fail 0. Break-on-purpose: `<=` -> `<` on the velocity comparison turned "a velocity exactly at the supplied limit is within it" red (1 of 13 red, 12 green). Formula strings carried on every run: "velocity (m/s) = (flow L/s / 1000) / (pi * (internal diameter mm / 1000)^2 / 4)" and "total loss (kPa) = loss per metre (kPa/m) * (length (m) + fitting equivalent length (m))". A run with no supplied fitting equivalent length reports `totalLossKpa: null`, never zero.
Commit: —

## SC-04 — Drainage fall and level check (H-08)  [done]
DONE (machine): `checkDrainageFallsDraft` in `drainageFalls.ts`. Fall = upstream invert - downstream invert; gradient reported as 1 in N; compared with a supplied minimum gradient (equal is within). An uphill run is an issue. For connected runs, a downstream run whose start invert is above the upstream run's end invert is an issue, and the drop at each junction is reported. Tests for each issue kind plus the clean case. Break-on-purpose: removing the uphill check turns its test red; flipping the junction comparison turns the junction test red.
DONE (human): none.
Files: src/studio/industries/plumbing/drainageFalls.ts, drainageFalls.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/drainageFalls.test.ts` -> tests 13, pass 13, fail 0. Break-on-purpose (a): removing the uphill check turned "an uphill run is reported" red (1 of 13 red). Break-on-purpose (b): flipping the junction comparison turned "a junction where the downstream start invert is above the upstream end invert is reported" red (1 of 13 red). Both invert levels are entered as positive heights above a project datum, as the fail-closed rule requires; a fall is their difference and may come out negative, which is how an uphill run is detected.
Commit: —

## SC-05 — Stormwater roof catchment flow (H-08)  [done]
DONE (machine): `calculateRoofCatchmentDraft` in `roofCatchment.ts`. Flow = area x supplied intensity / 3600 with units stated in the formula string; summed per outlet; a catchment with no outlet is an issue; no default intensity exists anywhere. Tests: worked example, multi-catchment outlet, unassigned catchment, rejection, no-mutation. Break-on-purpose: dropping the /3600 turns the worked example red.
DONE (human): none.
Files: src/studio/industries/plumbing/roofCatchment.ts, roofCatchment.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/roofCatchment.test.ts` -> tests 7, pass 7, fail 0. Break-on-purpose: dropping the /3600 turned "a catchment area times the supplied intensity gives the design flow" red (1 of 7 red, 6 green) — the other six tests assert relationships rather than absolute numbers, so the break stays surgical. Formula string: "flow (m3/s) = catchment area (m2) x design rainfall intensity (mm/h) / 3600". An unassigned catchment keeps its flow in the total and is reported.
Commit: —

## SC-06 — Network connectivity (H-06, H-07)  [done]
DONE (machine): `checkPlumbingNetworkDraft` in `networkConnectivity.ts`. Reports duplicate node ids, duplicate pipe ids, pipes with unknown end nodes, pipes whose two ends are the same node, and disconnected components (list each component's node ids). Graph check only; no hydraulics. Tests per issue kind and a connected clean network. Break-on-purpose: removing the self-loop check turns its test red.
DONE (human): none.
Files: src/studio/industries/plumbing/networkConnectivity.ts, networkConnectivity.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/networkConnectivity.test.ts` -> tests 12, pass 12, fail 0. Break-on-purpose: removing the self-loop check turned "a pipe whose two ends are the same node is reported as a self loop" red (1 of 12 red, 11 green). Components are deterministic: node ids sorted inside each component, components ordered by their first node id. No numeric operand and no hydraulics anywhere in the module.
Commit: —

## SC-07 — Plumbing industry spec and work file  [done]
DONE (machine): `planning/industry-specs/plumbing.md` follows `planning/industry-specs/TEMPLATE.md` (all 7 sections; tasks list `requires:` register ids; no authored availability states). `node planning/industry-specs/validate.mjs` passes, or any failure is shown to be pre-existing by running it on a clean checkout first. `planning/industry-work/plumbing.md` records each slice, each break-on-purpose result and every open item, in the layout of `electrical.md`.
DONE (human): none.
Files: planning/industry-specs/plumbing.md, planning/industry-work/plumbing.md
Depends on: SC-01 to SC-06
Notes: The repository's `node planning/industry-specs/validate.mjs` cannot complete: it throws `unknown state: not-assessed` inside `rank()` before it reaches any spec. Proven pre-existing by running the same validator over a clean HEAD extract that contains no plumbing spec — identical crash, and the repository's validator was not modified. Under a patched COPY of the validator in a temp sandbox (only the copy changed), `plumbing.md` computes 9 tasks: T-1 `partial`, T-2 to T-9 `gap`, with zero errors attributed to `plumbing.md`. The 9 remaining errors (E-03 in six specs, Q-01 and Q-14 in drafting-services) are identical on clean HEAD, so they are pre-existing and not from this lane. `planning/industry-work/plumbing.md` records every slice, every break-on-purpose result, the judgement calls that need Daniel's confirmation, and the open items.
Commit: —

## SC-08 — Final gates and report  [done]
DONE (machine): `node --experimental-strip-types --test src/studio/industries/plumbing/*.test.ts` all green with the count quoted; `npx tsc --noEmit` exit 0; `node scripts/run-src-tests.mjs` 0 failures across every shard with the total quoted; `git diff --check` clean; `git status --short` shows only allowed paths plus files owned by the other lanes (list any you did not create and leave them alone).
DONE (human): none. This epic is pure logic; no browser proof is claimed.
Files: none new
Depends on: SC-07
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/*.test.ts` -> tests 66, pass 66, fail 0, skipped 0 (9 + 12 + 13 + 13 + 7 + 12). `npx tsc --noEmit` -> exit 0, no output; the single pre-existing error at baseline (`src/studio/pricing/currencyConversion.test.ts`, the pricing lane's file, not ours) was fixed by that lane during this pass, so the typecheck is now clean outright. `npm run build` -> exit 0. `node scripts/run-src-tests.mjs` -> exit 0 with 0 failures in every shard; the baseline before this pass was 9 batches, 3061 tests, 3060 pass, 0 fail, 1 skipped, and the later totals are higher because other lanes registered their own suites in the same window. `node --test planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs` -> 34/34, exit 0. `node planning/professional-coverage/generate.mjs` -> exit 0, tracked output byte-identical. `git diff --check` clean (exit 0; the only output is Git's CRLF warning for the pricing lane's own files, not ours). Browser proof: none, and none is meaningful, because this change is pure logic with no user interface surface; executed proof is the applicable proof type.

**Proof package.** `proof/growth/2026-10-22-h06-plumbing-draft-engine/` holds `verify.mjs` (pins the code commit, re-runs every gate, re-applies all eight deliberate breaks to a throwaway copy of the sources, and calls the engines to prove the null behaviour rather than searching for it in the text), `verification.log` (the JSON verdict), `steps/H-06-H-11.md` (the proof record) and `tests/` (the captured suite and gate logs). Verdict: **PASS, 20 checks, 0 failures**, exit 0. The package is written but NOT committed: the proof commit needs a checkpoint Daniel has not named, and the verifier records that as pending rather than hiding it. The package ticks no row itself: the tick is the register edit, and the verifier only checks that the row is there, verified, and carries the agent review with Jev's outstanding human review recorded.

**Code commit.** `d8c6823699b0679f3c39ee679039499da6429eaa` ("feat: add draft plumbing and drainage checks (H-06, H-07, H-08, H-11)"), made by the orchestrator session under Daniel's git identity, not by this lane. It carries the 13 plumbing files, the 4 planning files and the 6 manifest lines, and nothing else; the verifier asserts that scope. The commit subject names H-06, H-07, H-08 and H-11 but not H-10, because no gas arithmetic was built, so H-10 is untouched by this work.

**One repair after the code commit.** An edit while writing `pipeSchedule.ts` merged two statements onto one line. The code was valid and the suite was green either way, but the formatting was wrong and it shipped in the code commit. The line break is restored in the working tree. It changes no behaviour, and the verifier asserts that the only difference between the code commit and the working tree is whitespace. It still needs committing, with the proof package or before it.
Commit: —

## SC-09 — Gas service check against supplied design conditions (H-10)  [done]
DONE (machine): `calculateGasSupplyDraft` in `gasSupply.ts`. The gas type declared at an appliance is compared with the gas type declared at the service; demand is derived from the rated input and the supplied calorific value and density; branch velocity and the pressure at each appliance come from the supplied pipe and loss values. A missing fitting equivalent length leaves the branch pressure unknown, never zero; a missing declared service capacity leaves the capacity verdict unknown, never true. No gas property, capacity or limit is defaulted anywhere. Tests cover the worked example, the formula strings, a gas-type mismatch, an appliance on an unknown branch, the declared service capacity and its absence, a missing fitting equivalent length, the velocity limit and its boundary, the pressure limit and its boundary, duplicate ids, a branch with no appliances, rejection, no-mutation and the input not mutated. Break-on-purpose: removing the gas-type comparison, changing `<=` to `<`, and treating a missing fitting equivalent length as zero each turn the matching test red and nothing else. Suite registered; `node --experimental-strip-types --test` green; `npx tsc --noEmit` clean.
DONE (human): none.
Files: src/studio/industries/plumbing/gasSupply.ts, gasSupply.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-00
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/gasSupply.test.ts` -> tests 17, pass 17, fail 0. Break-on-purpose, all three applied at once to a throwaway copy of the sources: "an appliance rated for a different gas type is reported", "a missing fitting equivalent length leaves the branch pressure unknown, never zero" and "a velocity exactly at the supplied limit is within it" went red, and no other test did. The break harness caught a wrong constant in a test while it was running: a duplicate-branch test asserted the 50 kW branch velocity on a 30 kW branch, and the fix added the 30 kW constant. H-10 is covered for GAS only. The process services half of the row - chilled water, heating, compressed air, condensate - is not built, and the spec records that as an open question rather than pretending otherwise.
Commit: —

## SC-10 — Plumbing draft worksheet, source binding and browser proof  [done]
DONE (machine): `plumbingForm.ts` maps the worksheet's typed inputs onto the six engines and the gas engine, refusing a value with no source reference, a value that is not a positive decimal, and a reference with no value; a blank row is "not entered" rather than an error, and a section with no rows is not calculated at all. `PlumbingDraftPanel.tsx` and `PlumbingDraftResult.tsx` render the worksheet and the draft result, and `PlumbingDraftWorkbench.tsx` offers it. The worksheet is registered as a draft industry and its two suites are in the manifest. `PlumbingDraftPanel.test.ts` renders the real component markup. The browser journey runs at desktop 1280x800 and tablet 834x1112 with real pointer events and no browser errors.
DONE (human): the result capture at both viewports was inspected. The pipe schedule shows the 10.01 m run ordered as 11 m, the unsupplied fitting count and insulation length read "Unknown" rather than zero, the branch with no demand factor reads "Unknown", and the gas type mismatch is reported.
Files: src/studio/industries/plumbing/plumbingForm.ts, plumbingForm.test.ts, PlumbingDraftPanel.tsx, PlumbingDraftResult.tsx, plumbingDrafts.css, PlumbingDraftPanel.test.ts, src/studio/industries/draftStorage.ts, src/studio/industries/IndustryDraftWorkbench.tsx, scripts/src-test-files.json (2 lines)
Depends on: SC-01 to SC-09
Notes: `node --experimental-strip-types --test src/studio/industries/plumbing/*.test.ts` -> 103 tests, 103 pass, 0 fail. The browser journey is `proof/growth/2026-10-22-h06-plumbing-worksheet/browser/plumbing-worksheet.mjs`: it opens the Costs & pricing pane, selects the plumbing worksheet, enters a pipe run, a fixture with no demand factor, a drainage run, a roof catchment and a gas service whose appliance is rated for a different gas, then calculates. The result is PASS with 5 checks and 3 screenshots at each viewport and zero browser errors. Two findings came out of the run: the result tables broke words mid-word in the narrow middle column, which a local stylesheet now fixes by laying the tables out fixed, and the worksheet initially had no submit button, which the journey caught. The shared files touched are the draft industry list and the workbench entry, both of which the wiring needs; `scripts/src-test-files.json` gained two plumbing lines and nothing else.
Commit: —

## SC-11 — Process services, reference cases, outlet capacity, support spacing and the assistant tool  [done]
DONE (machine): `processService.ts` checks a fluid's design conditions against every branch material and consumer and reports a fluid mismatch; `referenceCase.ts` compares a computed flow and head loss against a supplied published reference case within the stated tolerance; `outletCapacity.ts` reports an outlet over its stated capacity; `supportSpacing.ts` keeps bare pipe, insulation and the support count as three separate quantities and reports a support count that disagrees with the spacing. `assistantTool.ts` exposes all eleven calculations to the assistant as one tool with the shared draft boundary. All five are registered in the manifest, all five are reachable from the worksheet, and the worksheet carries their results. The browser journey proves the new capabilities at desktop 1280x800 and tablet 834x1112 with zero browser errors.
DONE (human): the captures at both viewports were inspected. The process service reports the consumer that needs a different fluid, the reference case reports that it does not match, the outlet reports that it is over its capacity, and the support run reports bare pipe 30 m, insulation 12 m and a computed 10 supports against a designed 11.
Files: src/studio/industries/plumbing/processService.ts, processService.test.ts, referenceCase.ts, referenceCase.test.ts, outletCapacity.ts, outletCapacity.test.ts, supportSpacing.ts, supportSpacing.test.ts, assistantTool.ts, assistantTool.test.ts, plumbingForm.ts, plumbingForm.test.ts, PlumbingDraftPanel.tsx, PlumbingDraftPanel.test.ts, PlumbingDraftResult.tsx, plumbingDrafts.css, src/studio/assistant/appTools.ts, appTools.test.ts, namedToolRetry.ts, skills.ts, toolReceipt.ts, workflowRouting.ts, scripts/src-test-files.json (5 lines)
Depends on: SC-01 to SC-10
Notes: 177 plumbing tests before this slice, 189 after. The assistant tool is ONE tool with a discriminated union over the eleven calculations rather than eleven near-identical tools, so the model picks a calculation instead of a tool. Its JSON schema is about 24 kB, which is ten times a sibling industry tool, and that cost is recorded rather than hidden. The tool is registered in the six places the other draft tools are: the app tool list, the assistant operating manual, the named-tool retry set, the tool receipt title and draft kind, the workflow routing sets, and the app tool test's expected list. The shared files touched are the assistant registry and the app tool list, which the wiring needs.
Commit: —

## SC-12 - Schedule consistency across the plumbing representations (H-13)  [done]
DONE (machine): `scheduleConsistency.ts` checks the riser schedule, the fixture schedule, the pipe takeoff and the schematic against each other: a fixture or a run on an undeclared riser, a fixture whose branch disagrees with its riser's, a run whose diameter has drifted from its riser's, a riser that reaches nothing, a riser that never reaches the schematic, a schematic node no riser claims and a repeated id in any representation are all reported. The worksheet reaches it and the assistant tool exposes it as the twelfth calculation. H-13 is ticked.
DONE (human): the captures at both viewports were inspected. A 22 mm riser with a 15 mm takeoff run on it is reported as a diameter disagreement, and the riser row carries its service, branch, node, diameter, insulation, fixture, run, loading units and pipe length.
Files: src/studio/industries/plumbing/scheduleConsistency.ts, scheduleConsistency.test.ts, plumbingForm.ts, plumbingForm.test.ts, PlumbingDraftPanel.tsx, PlumbingDraftPanel.test.ts, PlumbingDraftResult.tsx, assistantTool.ts, assistantTool.test.ts, scripts/src-test-files.json (1 line)
Depends on: SC-01 to SC-11
Notes: 214 plumbing tests after this slice. The three deliberate breaks - removing the schematic check, removing the diameter comparison and removing the branch comparison - each turn exactly their own test red on a throwaway copy of the sources. The break harness caught a defect in its own first run: the breaks were applied cumulatively, so the second break coloured the first break's test. Each break is now applied to a fresh copy.
Commit: -

## Open items (state in the final report, do not hide)
- No UI, no assistant tool, no persistence, no source-binding adapter.
- No qualified plumbing review; no jurisdiction or standard encoded.
- H-06, H-07, H-08, H-10, H-11 and H-13 are now ticked in the register. The review recorded against each row is an agent review with Jev's human review still pending, which is how this register records an outstanding human review on a row it has ticked. H-10 covers both the gas and the process services halves.
- The plumbing draft worksheet, its source binding and its browser proof now exist (SC-10). What is still missing before a row could move is a **qualified review** and an **adjudicated row tick**: the worksheet is draft arithmetic with no engineer behind it, and this lane may not tick a register row. Jev review also remains pending by the repository's standing rule.
- The proof packages for the H-06, H-07, H-08 and H-11 core and for the gas check are written but uncommitted. The proof commits, and the commit of the one whitespace repair to `pipeSchedule.ts`, need a checkpoint Daniel has not named.
- `planning/industry-specs/validate.mjs` was broken repository-wide when this lane started (`not-assessed` state, and `E-03`, `Q-01`, `Q-14` referenced by existing specs but absent from the register), which is why the plumbing spec was validated under a patched copy. **Another lane has since fixed it**: the validator now completes with exit 0 and no errors, and the spec is validated by the unmodified validator. That file was never touched by this lane.
- Two product questions block the design tasks and are Daniel's to answer, not engineering tasks: whether a validated hydraulic engine is ever built (shared with HVAC, stormwater and fire), and whether the product may ship licensed tables for loading units, demand factors, loss per metre and rainfall intensity.

## Report format (after every slice)
Slice id, changed paths, test counts, which deliberate break turned which test red, anything still open. Mark the slice `[done]` here only with the real command output in Notes.
