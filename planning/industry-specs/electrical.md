# Industry specification: Electrical building services

Drafted 2026-10-22 against `planning/industry-specs/TEMPLATE.md` v1. Availability is computed by `node planning/industry-specs/validate.mjs`; no state is asserted here.

**Why this profile was written.** Daniel's launch scope of 2026-10-22 names electrical. Category N is a whole-category gap in the register, so this spec says what a practitioner would do, what the draft arithmetic in `src/studio/industries/electrical/` can and cannot support, and where the blockers sit. The draft modules are not a capability claim: they have no UI, no source-binding adapter and no qualified review.

## 1. Profile binding

Verbatim from `planning/professional-coverage/industries.mjs`:

```
Electrical building services|Electrical engineer / contractor|Coordinate lighting, power and distribution|Load brief, building model and device data|Circuit schedule, routes and checked calculations|H,N,O,T
```

Register id: **IND-33** (HVAC is on line 33 of that file and is IND-30, so this profile on line 36 follows that offset; confirm against the register before relying on the number). Inherited: H, N, O, T plus the universal set.

## 2. People and jobs

| Role | Does | Signs off |
|---|---|---|
| Electrical engineer / designer | Load assessment, circuit design, protection and cable selection | The design and its calculations |
| Electrical contractor / estimator | Measures, prices, installs and tests | Installed work and test records |
| Draftsperson | Produces layouts, single-line diagrams and schedules | Drawing accuracy |
| Inspector / certifier (external) | Assesses compliance and issues certificates | Compliance, **never X-Ray** |

Project types: **new work**, **repair / replacement** (switchboard upgrades, rewires), **inspection and testing**, **maintenance**.

## 3. Workflow

| Stage | Real work | DAY stage |
|---|---|---|
| Receive | Plans, load brief, equipment data | DAY-01, DAY-02 |
| Layout | Place points, lights, boards and containment | DAY-03 |
| Schedule | Circuit register, load schedule, board schedule | DAY-03 |
| Check | Voltage drop, cable lengths, spare ways, circuit identity across documents | DAY-03, DAY-04 |
| Price | Cable by length, containment by length, devices by count, labour | DAY-05 |
| Issue | Layouts, single-line diagrams, schedules | DAY-06 |
| Test | Record test results and hand over | DAY-07 |

**Finding.** The "Check" stage is where draft arithmetic can help today, because each check is a comparison of supplied records, not a solver. The "Select" step (choose a cable, choose protection) is deliberately absent: it needs a validated method and qualified review.

## 4. Task catalogue

#### T-1 Take off points, devices and containment from a plan
intent:      Count devices and measure containment and cable runs for pricing
inputs:      A calibrated plan (any source, including a consultant's drawing)
outputs:     Device counts by type, containment and cable lengths by route
requires:    T-01, T-03, T-05, T-10, T-11
origin:      [P]
notes:       Reachable without an electrical engine: it is calibrated 2D takeoff. Cable order length rounds up to a whole metre. Route length arithmetic exists in draft (`containmentRoute.ts`) but is not wired to takeoff.

#### T-2 Keep circuit identity consistent across drawings and schedules
intent:      Make sure each circuit has one id, one board and one place in every document
inputs:      Circuit register, drawings, schedules, board schedule
outputs:     A list of disagreements for the designer to resolve
requires:    N-01, N-07, D-07
blocked-by:  No drawn single-line diagram and no source-binding adapter; the check itself exists only as draft logic
origin:      [P]
notes:       Ids match exactly ("C1" and "c1" differ). A multi-pole device entered one way per pole passes the circuit-to-board join and is flagged by the board check, which is intended.

#### T-3 Assemble a load schedule
intent:      Reconcile connected load and demand per board
inputs:      Loads per circuit, diversity factors the designer supplies, declared board totals
outputs:     Connected kW per board, demand where every factor is supplied, mismatches against declared totals
requires:    N-02, N-07, Q-08
blocked-by:  Diversity factors come from the designer's cited basis; X-Ray holds no tables and no validated method
origin:      [P]
notes:       A missing factor leaves demand unknown, never zero. Nothing is rounded; any caller that rounds demand must round up.

#### T-4 Check voltage drop against the designer's limit
intent:      Compare cable voltage drop with a limit the designer states
inputs:      Current, route length, the cable's published mV/A·m figure, allowed percentage
outputs:     Drop in volts and percent, within or beyond the supplied limit
requires:    N-03, N-08, Q-08
blocked-by:  No cable library, no validated calculation method, no qualified review
origin:      [P]
notes:       "Within the supplied limit" is not compliance with any wiring standard. Cable selection, current capacity, grouping and temperature correction are excluded.

#### T-5 Price an electrical installation
intent:      Build a priced estimate from measured quantities, devices and labour
inputs:      Takeoff from T-1, device and cable prices, labour rates
outputs:     Priced estimate with build-ups and preliminaries
requires:    E-01, E-02, E-03, E-08, E-09, E-15
origin:      [P]
notes:       Shared pricing infrastructure, not electrical-specific.

#### T-6 Record testing and hand over
intent:      Capture test results against the circuit register as the handover record
inputs:      Measured test values per circuit, instrument records
outputs:     Test record, deviations, handover pack
requires:    N-14, F-06, F-07
blocked-by:  N-14 and F-06 are gaps; no test-record model exists
origin:      [P]
notes:       The record is a legal handover artefact. Test limits and pass criteria belong to the designer or standard and are never encoded here.

## 5. Capability assessment

Computed by `validate.mjs`.

- **T-1 and T-5** depend on existing takeoff and pricing rows, not on an electrical engine.
- **T-2, T-3, T-4** have draft arithmetic behind them but remain gaps in the register until UI, adapter, review and browser proof exist.
- **T-6** is a data and operations gap.

## 6. Sources

| Key | Title | Publisher | Date | Reference | Used for |
|---|---|---|---|---|---|
| XR-REG | PROFESSIONAL-A-Z-CHECKLIST.md category N assessment | This repository | 2026-09-10 | `PROFESSIONAL-A-Z-CHECKLIST.md` | Establishing that N is a whole-category gap and that a validated solver or licensed adapter plus qualified review is required |

No external source was consulted. No wiring standard, cable table, protection curve or jurisdiction rule is encoded or cited. All tasks are `[P]`.

## 7. Open questions

1. **Designer or contractor?** T-1 and T-5 serve the contractor now; the design checks need a decision on whether X-Ray serves designers at all without a validated engine.
2. **Cable data.** Will users enter mV/A·m from their own tables, or will a licensed library be bought?
3. **Which jurisdiction first**, and who does the qualified review?
4. **Residential vs commercial.** Do residential jobs need only T-1, T-5 and T-2, leaving T-3 and T-4 for commercial?
