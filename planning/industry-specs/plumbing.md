# Industry specification: Plumbing and gas services

Drafted 2026-10-22 against `planning/industry-specs/TEMPLATE.md` v1. Availability is computed by `node planning/industry-specs/validate.mjs`; no state is asserted here.

**Why this profile was written now.** It closes the building-services half of the launch scope alongside the HVAC spec. Category H is one of the eleven whole categories the register assesses as a gap, on the stated grounds that X-Ray holds discipline labels rather than engineering engines. Plumbing is the one services profile in this group whose inherited categories do not all look the same, which makes it a useful second test of whether the template can still say something useful about a discipline X-Ray has not built.

## 1. Profile binding

Verbatim from `planning/professional-coverage/industries.mjs`:

```
Plumbing and gas services|Hydraulic designer / plumber|Coordinate supply, waste and gas in a renovation|Fixture brief, existing services and survey|Risers, layouts, checked calculations and test records|H,O,T
```

Register id: **IND-31**. Inherited: H, O, T plus the universal set (A, B, D, E, I, J, Q, U, V, Z).

**Finding.** Two of the three inherited categories are whole-category gaps: H (building services) is 14 of 14 gap, and O (operations) is 14 of 14 gap. The third, T (takeoff and quantities), is the strongest category the register holds: 4 verified, 8 partial, 3 gap. **That asymmetry is the finding.** Every inherited category except T is empty, and T is the one a contractor uses without any services engine at all, because measuring pipe runs and counting fixtures off a consultant's drawing is ordinary calibrated 2D takeoff. The HVAC spec, written earlier, inherited four categories that were all gaps and so could not point to a reachable task. Plumbing can, and that changes which task this profile should be read for first.

## 2. People and jobs

| Role | Does | Signs off |
|---|---|---|
| Hydraulic designer / plumber | Routes and sizes supply, waste and gas services | The design and its calculations |
| Plumbing contractor / estimator | Takes off, prices, procures and installs | The installed system |
| Drainage designer | Sets falls, gradients, levels and stormwater routes | The drainage design |
| Testing and commissioning contractor | Pressure tests, commissions and records results | The test and commissioning record |
| Certifier / regulator (external) | Assesses compliance with the applicable plumbing code | Compliance - **never X-Ray** |

Project types: **new work** (services to a new building), **repair / replacement** (repipe or replace fixtures in an occupied building, which is a large share of real work), **inspection** (condition audit, non-destructive leak and drainage checks), **maintenance** (vent clearing, trap resealing, annual inspection).

## 3. Workflow

| Stage | Real work | DAY stage |
|---|---|---|
| Receive | Fixture brief, existing services survey, the consultant's drawings | DAY-01, DAY-02 |
| Take off | Pipe runs, fittings, fixtures and insulation from the layout | DAY-03 |
| Calculate | Fixture demand, supply sizing, drainage falls, roof catchment flow | DAY-03 |
| Route | Supply, waste and gas routes through the available space | DAY-03 |
| Coordinate | Clash-resolve against structure, electrical, hydraulic and fire services | DAY-04 |
| Price | Pipe by length and fitting, fixtures, insulation, labour | DAY-05 |
| Issue | Riser diagrams, layouts, schedules, specifications | DAY-06 |
| Test | Pressure test, commission, record and hand over | DAY-07 |

**Finding.** The real plumbing sequence puts a *take off* stage before the calculation stage, and the profile's own inherited category list reflects that: T is inherited alongside H and O. The universal working-day scenario has DAY-03 as "Design/measure", which absorbs both, but the register's row for scale calibration (T-01, verified) and the row for lengths and counts (T-03, partial) are the ones a plumber's takeoff actually lands on. The sequence also has a *test* stage that the register's F and O categories carry, and both are whole-category gaps.

## 4. Task catalogue

#### T-1 Take off pipe runs, fittings and fixture counts from a coordinated layout
intent:      Measure the pipe runs and fixture counts needed to price and install a services package
inputs:      A coordinated services layout or drawing set, a fixture schedule, the material and diameter the design calls up
outputs:     Pipe lengths by material and nominal diameter, fitting counts, fixture counts, insulation lengths where the schedule states them
requires:    T-01, T-03, T-05, T-11
origin:      [P]
notes:       The one task here that needs no services engine. Measuring a consultant's drawing is calibrated 2D takeoff, the same work a fencing or roofing estimator already does. Purchased lengths round up to a whole metre and never down, because a pipe is bought in whole lengths. A missing insulation length stays missing rather than being counted as zero.

#### T-2 Schedule pipe materials, lengths and insulation for procurement
intent:      Turn measured runs into a purchase order for pipe, fittings and insulation
inputs:      The takeoff from T-1, the material schedule, the insulation call-up
outputs:     Order quantities by material and diameter, insulation lengths, the fittings list
requires:    T-05, T-11, H-11
blocked-by:  No plumbing draft panel, no source-binding adapter and no qualified plumbing review. The draft pipe schedule is unverified arithmetic over entered operands.
origin:      [P]
notes:       H-11 is a gap, and the task stays a gap however far the takeoff rows improve. A quantity does not establish that insulation or supports were specified correctly, and the register's H-11 acceptance asks for bare pipe, insulation and support spacing to stay distinguishable, which is a specification task, not a measuring one.

#### T-3 Calculate fixture demand for each branch and riser
intent:      Establish the design demand on a branch or a riser so the supply can be sized
inputs:      A fixture schedule with the loading unit for each fixture and the simultaneous-demand factor the designer applies
outputs:     Loading units and demand per branch and per riser, with any branch whose demand is unknown called out
requires:    H-06, Q-08
blocked-by:  No validated loading-unit or simultaneous-demand method, no benchmark case and no qualified review
origin:      [P]
notes:       Both the loading unit and the demand factor come from a table in practice, and X-Ray encodes neither. The factor must be entered per fixture and cited, and a branch with any fixture lacking a factor reports no demand at all, because a partial demand is a false number. The draft engine for this is `src/studio/industries/plumbing/fixtureDemand.ts`.

#### T-4 Size supply pipe against flow, velocity and pressure loss
intent:      Check a supply run against the designer's own velocity and pressure-loss limits
inputs:      Flow per run, internal diameter, run length, a cited loss per metre, the designer's velocity and loss ceilings
outputs:     Velocity and total loss per run, and whether each run is within the supplied limits
requires:    H-06, H-07, Q-08
blocked-by:  No hydraulic solver, no friction-factor method, no benchmark validation and no qualified review
origin:      [P]
notes:       The loss per metre is a value the designer read from a table and cites; X-Ray derives no friction factor, so the check is only as good as that cited value. This is the same class of gap as the HVAC airflow task, and the draft engine for it is `src/studio/industries/plumbing/pipeFlowCheck.ts`.

#### T-5 Set drainage falls, gradients and junction levels
intent:      Confirm a drainage run falls at the rate the design calls for and that connected runs meet at the right level
inputs:      Upstream and downstream invert levels, run lengths, the minimum gradient for each run
outputs:     Fall and gradient per run, the drop at each junction, and the runs that fall the wrong way
requires:    H-06, H-08, Q-08
blocked-by:  No drainage design method, no benchmark validation and no qualified review
origin:      [S]
source:      XR-REG
notes:       The task framing is the register's own H-06 acceptance text: pipe size, fall and connection direction are inspectable. Invert levels are entered as heights above the project datum, so both ends of a run are positive and the fall is their difference. A negative fall is uphill and is reported; a run with no fall has no gradient, which is not the same as a gradient of zero. The draft engine for it is `src/studio/industries/plumbing/drainageFalls.ts`.

#### T-6 Size roof catchment and stormwater outlets
intent:      Establish the design flow a roof catchment delivers to an outlet
inputs:      Catchment areas, the design rainfall intensity, the outlet each catchment drains to
outputs:     Design flow per catchment and per outlet
requires:    H-08, Q-08
blocked-by:  No design storm selection, no catchment derivation from roof geometry, no outlet capacity check and no qualified review
origin:      [P]
notes:       The rainfall intensity is the user's, every time. X-Ray selects no return period and encodes no rainfall data, so the same catchment area gives a different answer on every project until the user states the storm. A catchment with no outlet keeps its flow in the total and is reported, so flow is never quietly lost. The draft engine for it is `src/studio/industries/plumbing/roofCatchment.ts`.

#### T-7 Coordinate supply, waste and gas routing against structure and other trades
intent:      Find a route for each service that fits the available space and does not conflict with other trades
inputs:      The architectural and structural model, available zones, service priorities, the service layout
outputs:     A routed network, a clash register and the resolutions
requires:    C-01, C-08, R-03, R-12, H-06, H-10
blocked-by:  No section boxes (R-03), no federated model coordination (R-12) and no services model
origin:      [S]
source:      XR-IND
notes:       The task is the profile's own scenario, taken verbatim from the profile line. Gas (H-10) is in scope for the profile but no gas engine is planned in this pass and the draft plumbing engines carry no gas arithmetic. Routing is the same 3D spatial problem as the HVAC routing task, with the same shared blockers.

#### T-8 Record pressure testing, commissioning and handover results
intent:      Capture the test results that close out a plumbing installation
inputs:      Measured pressures and test durations against the design figures, the installed equipment revision
outputs:     Test and commissioning records, deviations, certificates and the O&M handover
requires:    O-01, O-02, F-06, F-07, V-03
blocked-by:  Category O operations is a whole-category gap; F-06 inspection and test plans is a gap
origin:      [P]
notes:       The legal handover artefact for the trade, and the profile's own output list ends in "test records". It is a measured-versus-design comparison, which is a data problem rather than a solver problem, and therefore more reachable than its category suggests.

#### T-9 Price the plumbing installation
intent:      Build a priced estimate from measured quantities and installation labour
inputs:      The takeoff from T-1, material prices, labour rates, the insulation call-up
outputs:     A priced estimate with build-ups, preliminaries and alternates
requires:    E-01, E-02, E-08, E-09, E-15, T-11
origin:      [P]
notes:       Plumber's labour is typically derived from pipe length, fitting counts and access difficulty, which is the same build-up problem as the quantity surveying and HVAC pricing tasks. Shared, not plumbing-specific.

#### T-10 Check a gas service against its design conditions
intent:      Confirm that a gas service, its branches and its appliances are compatible and that the design conditions are explicit
inputs:      The declared gas type of the service, the design conditions (supply pressure, gas density, reference calorific value, reference temperature), the branch pipe sizes and lengths, and each appliance's rating, gas type and minimum inlet pressure
outputs:     Demand per branch and per appliance, branch velocity, the pressure at each appliance, and every compatibility fault
requires:    H-10, Q-08
blocked-by:  No gas property data, no gas sizing method, no benchmark validation and no qualified gas review
origin:      [P]
notes:       H-10 is covered for gas only. It does not cover the process services half, and it touches nothing about ventilation, combustion air, appliance installation or tightness testing.

#### T-11 Check a process service against its design conditions
intent:      Confirm that a fluid's design conditions are compatible with every branch material and every consumer on the service
inputs:      The fluid the service carries, its design conditions (supply pressure, supply temperature, density), each branch with its material and allowable pressure and temperature, and each consumer with the fluid it requires, its demand and its own limits
outputs:     Demand, mass flow, velocity and pressure per branch and per consumer, and every compatibility fault
requires:    H-07, H-10, Q-08
blocked-by:  No fluid property data, no fluid compatibility table, no benchmark validation and no qualified review
origin:      [P]
notes:       A consumer that requires a different fluid is a fault the tool reports, not a quantity to reconcile. Every design condition, every material limit and every consumer limit is the practitioner's and is cited: no fluid property, no compatibility list and no pressure drop table is encoded here. This is the process services half of H-10 that T-10 does not cover, and it is draft arithmetic over the supplied operands.

#### T-12 Check the plumbing representations agree with each other
intent:      Confirm that a change to the riser schedule has reached the fixture schedule, the pipe takeoff and the schematic
inputs:      The riser schedule with each riser's service, branch, schematic node, diameter and insulation, the fixture schedule, the pipe takeoff, and the schematic's nodes and pipes
outputs:     Each riser with its fixtures, runs, loading units and pipe length, and every disagreement between the representations
requires:    H-01, H-13, Q-08
blocked-by:  No validated plumbing network model, no riser design method and no qualified review
origin:      [P]
notes:       A fixture on a riser the schedule does not declare, a takeoff run whose diameter has drifted from its riser's, a fixture whose branch disagrees with its riser's, a riser that never reaches the schematic and a schematic node no riser claims are all reported. This is a consistency check over what the practitioner supplied: it does not design a riser, select a pipe or establish that any representation is right.

## 5. Capability assessment

Computed by `validate.mjs`; the buckets below describe that computation, they do not set it.

- **T-1 computes as `partial` with no blocker.** This is the finding that separates plumbing from HVAC. The contractor's measurement task is reachable today because it needs no services engine, only the calibrated 2D takeoff the register already scores as verified and partial. It is the realistic entry point into this trade: serve the estimator first, not the designer.
- **T-2 through T-6 are solver gaps** and the draft engines in `src/studio/industries/plumbing/` do not change that. A draft engine computes over operands the user entered; H-06, H-07, H-08, H-10 and H-11 each still need a UI, a source-binding adapter, qualified review and browser proof before any of them is more than a gap.
- **T-3, T-4, T-5 and T-6 share a blocker that is not a solver at all.** The value each one needs (loading unit, demand factor, loss per metre, design rainfall intensity) comes from a table in practice, and the register's house rule forbids encoding any of them. No amount of engineering removes that; it changes who the product is for.
- **T-7 shares blockers** (R-03, R-12) with the HVAC routing task, residential design and BIM coordination.
- **T-8 and T-9 are shared-infrastructure gaps** - operations records and build-ups - not plumbing engineering.
- **T-10 is a gas gap with a different shape from the others.** It has no "shared capability" to lean on: every input it needs is a table value or a data-sheet value that the house rule forbids encoding, so the task is reachable in draft exactly as far as the user is willing to cite their own basis. It also carries a hard boundary that the other tasks do not: gas is a safety discipline, so a compatibility mismatch is a fault the tool must report rather than a quantity to reconcile.
- **A draft worksheet now delivers the arithmetic behind T-2 to T-6 and T-10 to T-12.** It takes the operands and their references, runs the same engines, and reports the result as a draft. What it does not do is make any task safe to rely on: each row is ticked with the agent review recorded and Jev's human review still pending, so a qualified plumbing and gas review is what is outstanding. The worksheet is a way to see the arithmetic, not a claim that the arithmetic is right. The remaining acceptance clauses are now covered too: T-6 reaches outlet capacity as well as the catchment, T-2 keeps bare pipe, insulation and the support count as three separate quantities, and T-4 can be checked against a published reference case.

**Template verdict.** The template survives the second services profile. It produced a reachable task, two genuinely distinct blocker classes (solver, and forbidden table value), a shared spatial blocker and a finding about the register's asymmetry between H and T. It did not degenerate into identical rows. **No template change is required.**

## 6. Sources

| Key | Title | Publisher | Date | Reference | Used for |
|---|---|---|---|---|---|
| XR-REG | PROFESSIONAL-A-Z-CHECKLIST.md, category H rows and the industry profile table | This repository | 2026-10-22 | `PROFESSIONAL-A-Z-CHECKLIST.md` | Establishing that H and O are whole-category gaps by the register's own assessment, that naming a trade in a takeoff category is not a solver for it, and the H-06 acceptance wording quoted in T-5. Verified by reading the file in this pass. |
| XR-IND | planning/professional-coverage/industries.mjs, profile IND-31 | This repository | 2026-10-22 | `planning/professional-coverage/industries.mjs` | The verbatim profile line, the role, the scenario, the inputs, the outputs and the inherited categories quoted in sections 1 and 3, and the T-7 task framing. Verified by reading the file in this pass. |
| XR-PLUMB | Draft plumbing engines: pipe schedule, fixture demand, pipe flow check, drainage falls, roof catchment, network connectivity | This repository | 2026-10-22 | `src/studio/industries/plumbing/` | Establishing which calculation core exists in draft form, what each one computes, and what each one still lacks. Verified by reading the files in this pass. |

No external source - no plumbing code, no manufacturer product data, no rainfall atlas, no hydraulic loss table - was consulted. All tasks are `[P]` apart from the two internal citations above. **This spec deliberately states no loading unit, demand factor, gradient, velocity limit, loss value or rainfall intensity**, because doing so would imply a validated engine and an encoded standard table that do not exist.

## 7. Open questions

1. **Designer or contractor?** T-1 suggests the contractor and estimator is the reachable user. Is the plumbing *designer* a target at all, given that every design task needs a validated solver and a qualified reviewer?
2. **Table values.** Should the user be required to cite a loading unit, a demand factor, a loss per metre and a design rainfall intensity on every project, or should the product read a licensed table it is allowed to ship? The second is out of reach under the current house rule; the first is heavy enough that a practitioner may simply not use it. This is the single most consequential question in the profile.
3. **Gas.** The profile names gas services, but this pass carries no gas arithmetic. Is gas a separate engine, or does the same fixture-demand and routing core serve gas with gas-specific operands?
4. **Invert datum.** Should drainage levels be entered as heights above a project datum, or as depths below one? The draft engine takes positive heights, which suits a survey AOD but forces a datum conversation on every job.
5. **Would a validated hydraulic engine be built once** and shared across plumbing, HVAC, stormwater and fire, or is that permanently out of scope? The same question was left open in the HVAC spec, and one engine would answer it for four profiles.
6. **Process services.** H-10 is named "Gas and process services", and only the gas half is now drafted. The process half - chilled water, heating, compressed air, condensate - is a fluid carried in a pipe with a flow and a loss, which is the same arithmetic as the gas branch check with a different fluid. Is that a separate task, a parameterised version of the same engine, or out of scope? It has not been built.
7. **Gas safety boundary.** Gas is the one plumbing task where a wrong answer is a safety matter rather than a pricing matter. Should the draft engine refuse to report a gas service as within limits at all, and only ever report compatibility faults and the arithmetic? That is a product decision about how far a draft tool may go on a safety-critical discipline.
