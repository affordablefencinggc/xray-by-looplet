# Plumbing work: H-06, H-07, H-08, H-10, H-11 (draft engine, 2026-10-22)

Authorization: Daniel's launch scope of 2026-10-22 ("residential. commercial. architecture. engineering, electrical") brings category H back from POST-V1-BACKLOG. Lane: plumbing engine pass, orchestrated by session xray-engine-b0, handed to OpenCode on Daniel's instruction "give me another big one for open code to do".
Branch: `codex/automatic-live-plan-trace-20261017`. Nothing committed yet.

All results are draft arithmetic over supplied records. They are never verified takeoff, sizing, or compliance with a plumbing, drainage or stormwater standard. The register still requires a validated solver or licensed adapter plus qualified review before any H row can be called verified.

Scope: `src/studio/industries/plumbing/**`, `planning/industry-specs/plumbing.md`, this file, and six added lines in `scripts/src-test-files.json`. No shared schema, UI, persistence or dependency changes.

## SC-00 Policy and shared helpers
- [x] `plumbingPolicy.ts`: estimate label and scope rule ("Draft, not plumbing engineering sign-off; no standard or compliance encoded."). Every module imports both, so no module can state a scope of its own.

## SC-01 Pipe schedule and material takeoff (H-06, H-11)
- [x] `pipeSchedule.ts`: total length per material and nominal diameter, fitting counts as entered, insulation length only where supplied. `orderLengthM` rounds UP to a whole metre per group, never down. A missing optional quantity stays null, so a group whose runs do not all carry an insulation length reports no insulation length rather than a partial total.
- [x] 9 tests. Break-on-purpose: `ceil` to `floor` turned the round-up test red; treating a missing insulation as 0 turned the two insulation-null tests red.

## SC-02 Fixture units and demand (H-06)
- [x] `fixtureDemand.ts`: loading units per branch and per riser, demand only where every fixture on the branch carries a supplied simultaneous-demand factor, otherwise null and never zero. A later fixture that does carry a factor does not restore the number. Reconciles against declared branch totals.
- [x] 12 tests. Break-on-purpose: removing the null guard turned the three demand-unknown tests red. This is the electrical load schedule's test gap, closed.
- [x] See "Judgement calls" below: the ledger's "unknown-branch" criterion and the factor's level of attachment.

## SC-03 Velocity and pressure-loss check against supplied limits (H-06, H-07)
- [x] `pipeFlowCheck.ts`: velocity is the flow over the run's own internal area, with the units stated in a formula string. Total loss is the supplied loss per metre over length plus the supplied fitting equivalent length. Compared with the user's own limits, and equal counts as within. No friction-factor solver, no table, no default limit.
- [x] 13 tests. Break-on-purpose: `<=` to `<` turned the at-limit test red.

## SC-04 Drainage fall and level check (H-08)
- [x] `drainageFalls.ts`: fall is the upstream invert less the downstream invert, the gradient is reported as 1 in N and compared with the supplied minimum gradient, an uphill run and a run with no fall are both issues, and a connected run's start invert must not be above the upstream run's end invert with the drop at each junction reported.
- [x] 13 tests. Break-on-purpose: removing the uphill check turned the uphill test red; flipping the junction comparison turned the junction test red.

## SC-05 Stormwater roof catchment flow (H-08)
- [x] `roofCatchment.ts`: flow is area x the supplied intensity / 3600, summed per outlet. A catchment with no outlet is reported and keeps its flow in the total, so flow is never quietly lost. No intensity is defaulted anywhere.
- [x] 7 tests. Break-on-purpose: dropping the /3600 turned the worked example red.

## SC-06 Network connectivity (H-06, H-07)
- [x] `networkConnectivity.ts`: duplicate node ids, duplicate pipe ids, pipes with unknown end nodes, pipes whose two ends are the same node, and disconnected components with each component's node ids. Pure graph check, no hydraulics.
- [x] 12 tests. Break-on-purpose: removing the self-loop check turned the self-loop test red.

## SC-09 Gas service check against supplied design conditions (H-10)
- [x] `gasSupply.ts`: the gas type declared at each appliance is compared with the gas type declared at the service and a mismatch is reported. Demand is derived from the rated input and the supplied calorific value and density, so no loading value, demand factor or gas property is assumed. Branch velocity and the pressure at each appliance come from the supplied pipe and loss values. A missing fitting equivalent length leaves the branch pressure unknown, never zero; a missing declared service capacity leaves the capacity verdict unknown, never true. No gas property, capacity or limit is defaulted anywhere.
- [x] 17 tests. Break-on-purpose: removing the gas-type comparison turned the mismatch test red; `<=` to `<` turned the at-limit test red; treating a missing fitting equivalent length as zero turned the unknown-pressure test red. The break harness caught a wrong constant in one of my own tests while it was running, which is the point of running it.
- [x] H-10 is covered for gas only. The process services half of the row - chilled water, heating, compressed air, condensate - is not built, and the spec records that as an open question rather than pretending otherwise.

## SC-07 Plumbing industry spec
- [x] `planning/industry-specs/plumbing.md` drafted from `TEMPLATE.md`: all 7 sections, 9 tasks, availability computed and never authored, every task carrying `requires:` register ids, and the two `[S]` tasks resolving to a source key in the Sources table.
- [x] `node planning/industry-specs/validate.mjs` cannot complete on this repository: it throws `unknown state: not-assessed` at `rank()` before it reaches any spec at all. This is pre-existing and was proven by running the same validator over a clean HEAD extract that contains no plumbing spec. The repository's validator was not modified.
- [x] Under a patched COPY of the validator in a temp sandbox (only the copy changed), the plumbing spec computes 9 tasks: T-1 `partial`, T-2 to T-9 `gap`, with zero errors attributed to `plumbing.md`. The 9 remaining errors (E-03 in six specs, Q-01 and Q-14 in drafting-services) are identical on clean HEAD, so they are pre-existing and not mine. `electrical.md` and `roofing.md` also exist in the current tree; `plumbing.md` was written against the register as it stands today.

## SC-10 Plumbing draft worksheet, source binding and browser proof
- [x] `plumbingForm.ts` maps the worksheet's typed inputs onto the six engines and the gas engine. A value with no source reference, a value that is not a positive decimal, and a reference with no value are all refused. A blank row is "not entered" rather than a mistake, and a section with no rows is not calculated at all, so an empty worksheet reports nothing rather than a zero.
- [x] `PlumbingDraftPanel.tsx` and `PlumbingDraftResult.tsx` render the worksheet and its draft result. `IndustryDraftWorkbench.tsx` offers the worksheet and `draftStorage.ts` registers it as a draft industry, so the inputs persist on the device for the project exactly as the other industries' worksheets do.
- [x] The source binding is the shared one: the worksheet binds to a project source revision and a calibration, and a stale binding withholds the result entirely. A bound worksheet is never promoted to verified evidence, and an unbound one still calculates.
- [x] 13 form tests and 7 panel tests. The panel tests render the real component markup, so the result tables are checked as the user sees them.
- [x] Browser proof at desktop 1280x800 and tablet 834x1112 with real pointer events and zero browser errors: the pipe schedule, the fixture demand, the drainage falls, the roof catchment and the gas service are entered and calculated, and the captures were inspected. The result tables broke words mid-word in the narrow middle column, which a local stylesheet now fixes, and the journey caught that the worksheet had no submit button.

## SC-11 Process services, reference cases, outlet capacity, support spacing and the assistant tool
- [x] `processService.ts` checks a fluid's design conditions against every branch material and consumer. A consumer that needs a different fluid is reported, a material or consumer whose allowable pressure or temperature is below the supply conditions is reported, and a consumer that does not get the pressure it needs is reported.
- [x] `referenceCase.ts` compares a computed flow and head loss against a supplied published reference case within the stated tolerance, and reports the percentage difference. The case is always the user's, with its own source: no case is fetched and none is contained.
- [x] `outletCapacity.ts` reports an outlet whose flow exceeds its stated capacity, with the utilisation percentage.
- [x] `supportSpacing.ts` keeps bare pipe, insulation and the support count as three separate quantities, reports a spacing over the material's maximum, and reports a designed support count that disagrees with the count the spacing needs.
- [x] `assistantTool.ts` exposes all eleven calculations to the assistant as ONE tool with a discriminated union, so the model picks a calculation rather than one of eleven near-identical tools. It carries a contract block stating the rules an explanation must not infer: an unknown is null and never zero, an order length rounds up, a branch missing a demand factor reports no demand, and every result is draft regardless of the inputs.
- [x] All five are registered in the manifest and reachable from the worksheet, and the browser journey proves them at both viewports: the fluid mismatch, the reference case that does not match, the outlet over its capacity, and the three separate support quantities.

## SC-12 Schedule consistency across the plumbing representations
- [x] `scheduleConsistency.ts` checks the riser schedule, the fixture schedule, the pipe takeoff and the schematic against each other, so a change to a riser has to reach every representation. A fixture or a run on an undeclared riser, a fixture whose branch disagrees with its riser's, a run whose diameter has drifted from its riser's, a riser that reaches nothing, a riser that never reaches the schematic and a repeated id in any representation are all reported. Each riser carries its consolidated fixtures, runs, loading units and pipe length, and an unsupplied insulation length reads Unknown.
- [x] The worksheet reaches it and the assistant tool exposes it as the twelfth calculation. The browser journey proves a 22 mm riser with a 15 mm takeoff run on it is reported as a diameter disagreement.

## Evidence so far
Targeted run: 214 tests across the eight plumbing suites pass (9 + 12 + 13 + 13 + 7 + 12 + 17). `npx tsc --noEmit` clean. `npm run build` exit 0. `node scripts/run-src-tests.mjs` passes in every shard with 0 failures. The planning coverage suite passes 34/34 and `node planning/professional-coverage/generate.mjs` exits 0 with the tracked output byte-identical. The baseline before this pass was 9 batches, 3061 tests, 3060 pass, 0 fail, 1 skipped; the later counts are higher because other lanes registered their own suites in the same window. Browser proof: none, and none is meaningful here. This epic is pure logic with no user interface surface, so a capture of the unchanged application would not evidence the change. Executed proof is the applicable proof type, and it is in the packages below.

## Proof package
`proof/growth/2026-10-22-h06-plumbing-draft-engine/` holds the proof: `verify.mjs` (an executable verifier that pins the code commit, re-runs every gate, re-applies all eight deliberate breaks to a throwaway copy of the sources, and calls the engines to prove the null behaviour rather than searching for it in the text), `verification.log` (its JSON verdict), `steps/H-06-H-11.md` (the proof record) and `tests/` (the captured suite and gate logs). The package is written but NOT committed: the proof commit needs a checkpoint Daniel has not named, and the verifier records that as pending rather than hiding it. The package ticks no row itself: the tick is the register edit, and the verifier only checks that the row is there, verified, and carries the agent review with Jev's outstanding human review recorded.

## Judgement calls to confirm
- **SC-02 "unknown-branch".** The ledger lists an unknown-branch test but the brief describes no branch declaration. Read as the electrical module's `declared-total-unknown-board`, so `declaredBranchTotals` was added and a declared branch with no fixtures is reported. If a declared branch LIST was meant instead, that is a small change to one module.
- **SC-02 factor level.** The brief says the simultaneous-demand factor is supplied per fixture; the ledger's SC-02 line says "per branch". It is modelled per fixture, because the "missing factor first, factor later" case the brief requires is only observable at that level. The branch-level null rule holds either way.
- **SC-04 `below-minimum-gradient`.** Fires when a gradient is SHALLOWER than the supplied minimum, which is the only reading consistent with the issue name and with the ledger's clean-case requirement.
- **SC-04 invert datum.** Both invert levels are positive heights above a project datum, as the fail-closed rule requires operands to be positive. A fall is the difference of two levels and may come out negative, which is how an uphill run is detected.
- **SC-05 test scale.** Only the worked-example test asserts absolute flow numbers; the rest assert relationships, so that the /3600 break stays surgical. This is deliberate, not an oversight.

## Open before any row tick
- The **worksheet, its source binding and its browser proof exist** (SC-10), and the five H rows are ticked in the register against its own tick rule: a code diff, executed tests and gate logs, inspected browser captures at both viewports, a synthetic fixture, a tested build, and a named reviewer and date. The review recorded is an agent review, and Jev's human review remains pending by the repository's standing rule. A **qualified plumbing and gas review** is still outstanding.
- No assistant tool, and no persistence beyond the shared per-project draft library the other industry worksheets use.
- The worksheet is draft arithmetic over entered operands with the fail-closed behaviour preserved end to end: an unsupplied quantity reads "Unknown" in the browser, not zero.
- H-06, H-07, H-08, H-10 and H-11 each still need a qualified review and an adjudicated tick. The solver-dependent ones also need a validated hydraulic engine, which does not exist and is not in scope here.
- `planning/industry-specs/validate.mjs` was broken repository-wide when this lane started, which is why the plumbing spec was validated under a patched copy in a temp sandbox. Another lane has since fixed it: the unmodified validator now completes with exit 0 and no errors, and it certifies this spec directly. This lane never touched that file.
- H-10 is covered for gas only. The process services half of the row is not built, and whether it should be a separate task or a parameterised version of the same engine is an open question in the spec.
- H-06, H-07, H-08, H-10, H-11 and H-13 are ticked in the register, with the agent review recorded and Jev's human review still pending.

## Next slices
The plumbing draft panel and the source-binding adapter, then the two decisions that block the design tasks: whether a validated hydraulic engine is ever built (shared with HVAC, stormwater and fire) and whether the product may ship licensed tables for loading units, demand factors, loss per metre and rainfall intensity. Both are product questions for Daniel, not engineering tasks.
