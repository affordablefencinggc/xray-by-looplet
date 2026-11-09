# Codex handover and work order (written by the chief, Claude chat xray-engine-1c, 2026-11-09; plain ASCII)

You are Codex. This file is your whole assignment. You do the BULK of the remaining separate work (158 register rows in six lanes, listed in section 3) while the Claude chats keep the rows that sit inside the drawing, takeoff, review, field and
release code. You report ONLY in `C:/repos/xray-coordination/CODEX-COMMS.md` (read its top section first; it says how). Daniel does not answer questions: take the conservative default, write it down under
'Decisions taken', and carry on. A blocked item gets a BLOCKED report and you move to the next item. Never stop, never wait for a merge.

Paste line for Daniel: Read C:/repos/xray-coordination/CODEX-HANDOVER-2026-11-09.md, then C:/repos/xray-coordination/CODEX-COMMS.md, and work the lanes in order; report only in CODEX-COMMS.md.

## 1. Where things are (verify with git; do not trust a number in this file without checking it)

- Product: X-Ray by Looplet, a web studio for residential, commercial, architecture, engineering and electrical design and takeoff. Shared repo folder `C:/repos/xray-engine` (never edit it, never switch its branch).
- Integration branch: `codex/automatic-live-plan-trace-20261017`. Current tip: `git ls-remote github codex/automatic-live-plan-trace-20261017` (the private remote is named `github`). The chief pushes it after every wave.
- The register: `PROFESSIONAL-A-Z-CHECKLIST.md`, 375 rows, one line each (the line holds the acceptance sentence, what exists, the remaining boundary and the proof links). State today: 100 verified, 109 partial, 146 gap, 19 dependency-blocked, 1 failed.
  Live numbers: `node scripts/register-status.mjs` (per category) and `node scripts/build-countdown.mjs`. The generated table `public/industry-coverage/requirements.csv` has the same rows (read the State, Acceptance test, Benchmarks and Assessment columns).
- The chief is the Claude chat `xray-engine-1c`. It merges every delivery as a numbered wave, runs the gates, pushes, ticks rows and writes the register. Coordination files live OUTSIDE git in `C:/repos/xray-coordination/` so every clone sees them.
- Rules of the repo: `CLAUDE.md` (read first: countdown, launch scope, per-row shape, standing rules, working rules for chats), `AGENTS.project.md` (ignore `AGENTS.md`, it is a different product), `codex-work/README.md` (the older Codex brief; where it differs from this file, THIS FILE wins),
  `codex-work/NEXT-LOT.md` section 1 (the quality bar: edge cases walked and written down), `.agents/skills/ledger/SKILL.md`, `.agents/skills/xray-engine/SKILL.md`, `.agents/skills/fast-cdp-testing/SKILL.md`.
- Launch scope (Daniel, 2026-10-22): residential, commercial, architecture, engineering, electrical. That is why electrical, structural and HVAC come first in your order.

### Who else is working (do not edit their files; the board shows claims: `node scripts/coord/board.mjs status`)

| Who | Rows | Files they hold or are about to change (hands off, unless you claim and the board shows it free) |
|---|---|---|
| w-editor (Claude session xray-engine-64) | C-08 C-11 C-12 C-13 I-14 N-01 N-07 N-14 U-06 U-05 U-02 Q-07 | `src/studio/architect/*` (transforms.ts, parameters.ts, conversionReport.ts, model.ts, exchange.ts, ArchitectWorkspace.tsx ...); electrical files `circuitBoardJoin.ts`, `boardSchedule.ts`, `testHandover.ts`, `electricalSummary.ts`, `ElectricalSummaryExport.tsx`, `electricalIssueText.ts`, `ElectricalDraftResult.tsx`, `singleLineDiagram.ts`, `electricalCircuitRename.ts`, `circuitRegistry.ts`; `src/styles.css`; the touch-target tests |
| wk-ph01 (Claude agent) | F rows (F-14, F-07, F-01 next), PH-01 | `src/studio/industries/construction/*`, `projectRecords.ts`, `draftStorage.ts`, `IndustryDraftWorkbench.tsx` |
| wk-r14 (Claude agent) | R rows (3D review) | `src/studio/SourceModelViewer.tsx`, `SourceBuildingViewer.tsx`, `traceRecord.ts`, `modelViewSnapshot.ts`, `RenderStudio.tsx`, `architect/Architect3D.tsx`, `planCameraPose.ts`, `traceDigestState.ts`, and the plan-trace files (`engine/python/xray/plan_trace*.py`, `src/lib/planTrace*`, `src/studio/planTrace*.ts`) |
| wk-b12 (Claude agent, between jobs) | B, U rows | `src/studio/persistence/*`, project library and bin, `units.ts`, `UnitChoice.tsx`, onboarding files |
| the chief | the shared files below | `PROFESSIONAL-A-Z-CHECKLIST.md`, everything under `public/industry-coverage/`, `planning/professional-coverage/`, `scripts/src-test-files.json`, `package.json`, `package-lock.json`, `CLAUDE.md`, `proof/growth/2026-10-22-az-pricing-rows/rows.mjs`, the coordination folder except CODEX-COMMS.md Part 3 |

A new file in your own folder never conflicts with anyone. That is the whole design of your lanes: you add NEW modules, NEW test suites, NEW proof folders. You change an existing file only when `node scripts/who-lists.mjs <path>` (section 6) says it is safe AND the board shows it free.

## 2. The split in one table

| Lane | Rows to move | Where the code goes | Start when |
|---|---|---|---|
| CX-C Electrical engines (N-02 to N-06, N-08 to N-13) | 11 | `src/studio/industries/electrical/` (new files only) | now, in this order |
| CX-B HVAC, plumbing and fire (H-03, H-04, H-05, H-12) | 4 | `src/studio/industries/hvac/`, `plumbing/`, `fire/` (new files) | now, in this order |
| CX-A Structural engineering (S-01 to S-14) | 14 | `src/studio/industries/structural/` (new files) | now, in this order |
| CX-D Procurement and pricing research (P rows that are not blocked) | 11 | NEW folder `src/studio/procurement/` (the `src/studio/pricing/` files are listed by ticked E rows) | now, in this order |
| CX-F Set-out and phasing (SO-01 to SO-05, PH-02, PH-03) | 7 | NEW folder `src/studio/setout/` | now, in this order |
| CX-E Later engines: G geospatial, Y yards, L landscape, O operations, J jobs, K knowledge, M manufacturing, W whole-life | 111 | NEW folders `src/studio/industries/<name>/` (engines first; the panel mount waits for W0, section 3.6) | engines now, panels after W0 |

Total: 158 rows. What stays with the Claude chats (do not start): B C D E F I Q R T U X Z (the drawing, takeoff, review, field, import, quality and release code), V (project versions; waits on the account decision), A (accounts, dependency-blocked), PH-01, and every row marked dependency-blocked (19: A-*, P-03, P-11-style credential rows, parts of V X Z).

## 3. The lanes

Order for ONE Codex session: CX-C, CX-B, CX-A, CX-D, CX-F, CX-E. If Daniel runs two or three sessions at once (each in its OWN clone, own port, own branch family): session A takes CX-B then CX-A; session B takes CX-C then CX-D then CX-F; session C takes CX-E. Write the session letter in every report.
The wave shape for every lane: wave 0 is a REVIEW of the rows (read the register line, read the code, run it, compare, write what is true; the register can be stale: N-04 once said 'no engine' with an engine in the repo); then one wave per cluster of rows;
deliver a batch of 1 to 6 rows, then start the next batch at once from the new tip.

### 3.1 CX-C: Electrical engines (N-02 to N-06, N-08 to N-13) (11 rows)

- Read `codex-work/TOPIC-2-electrical.md` (the rows and what is missing, in the register's words), `planning/industry-work/electrical.md` and `codex-work/NEXT-LOT.md` section 2 item 3 (the N-03 cable-sizing specification: a person-supplied cable table, no standards numbers in code).
- The module folder is `src/studio/industries/electrical/` (76 files; pattern: a strict zod schema where every number carries a `sourceReference`, a pure `*Check.ts` returning findings in plain sentences with line numbers for imports, an all-or-nothing CSV importer on `csvTable.ts`, a form and result component, tests beside each file).
- N-01, N-07 and N-14 belong to w-editor (analysed and partly fixed in waves 116 to 121; their open owner questions 134 to 145 are in `C:/repos/xray-coordination/ROAD-TO-375-2026-11-04.md`). Do not touch those rows or the electrical files in the table in section 1.
- The scope rule that must stay: label 'Draft - not electrical engineering sign-off'; checks compare supplied records; they never select protection or establish compliance unless the arithmetic is stated exactly; a result never says a design is compliant, safe or permitted.
- Suggested order: N-03 (cable sizing from a supplied table), N-04 (protection coordination, version-bound curves supplied as data), N-02 (load schedule diversity from a supplied rule), N-05 and N-06 (lighting and earthing reference cases), N-08 (routes drawn on a plan, then fill and clearance), N-09 to N-13 (controls, telecom, security, energy, loops).

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| N-02 | partial | Electrical load schedules | Diversity and connected demand reconcile checked inputs |
| N-03 | partial | Cable sizing and voltage drop | Selected assumptions reproduce a checked calculation |
| N-04 | partial | Protection and fault coordination | Device curves and fault assumptions are version-bound |
| N-05 | partial | Lighting layout and calculations | Fixture data and measured illuminance match reference cases |
| N-06 | partial | Earthing and lightning protection | Conductors and test points link to reviewed design criteria |
| N-08 | partial | Cable tray and containment routes | Lengths, fill and clearances follow actual routing |
| N-09 | partial | Controls, PLC and I/O schedules | Each tag maps consistently to device, terminal and channel |
| N-10 | partial | Telecommunications and fibre | Ports, fibres, splices and loss budgets remain traceable |
| N-11 | partial | Security, CCTV and access systems | Device coverage and restricted credentials stay separate |
| N-12 | partial | Solar, batteries and EV charging | Equipment, demand and connection assumptions are explicit |
| N-13 | partial | Instrumentation and loop diagrams | Tag and loop changes propagate through affected documents |

### 3.2 CX-B: HVAC, plumbing and fire (H-03, H-04, H-05, H-12) (4 rows)

- Read `planning/industry-work/hvac.md`, `plumbing.md`, `plumbing-ledger.md`, `fire.md`. Existing folders: `hvac/` (31 files), `plumbing/` (34), `fire/` (11).
- H-03 airflow and pressure (a known network matches a checked calculation: fixtures with hand-computed expected values), H-04 heating and cooling loads (zone assumptions and WEATHER INPUT supplied by the person, reproducing a benchmark), H-05 equipment selection (selected duty reconciles specified performance and source data), H-12 plantroom clearances against actual geometry (read-only use of the architect model's exports; do not edit `src/studio/architect/*`).
- An independent walk once found H-07 and H-08 showing figures 1000 times wrong (kPa labelled Pa; L/s labelled m3/s). For EVERY figure your proof shows, write the hand calculation in the test or the README and compare. Stormwater stays m3/s (Daniel, 2026-10-29).

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| H-03 | partial | Airflow and pressure calculations | Known network matches checked design calculation |
| H-04 | partial | Heating and cooling loads | Zone assumptions and weather input reproduce benchmark results |
| H-05 | partial | Equipment selection schedules | Selected duty reconciles specified performance and source data |
| H-12 | partial | Plantroom access and coordination | Maintenance clearances are checked against actual geometry |

### 3.3 CX-A: Structural engineering (S-01 to S-14) (14 rows)

- Read `planning/industry-work/structural.md`, `structural-ledger.md`. Existing folder `src/studio/industries/structural/` (17 files: structuralForm.ts, memberSchedule.ts, loadCombinations.ts, modelConnectivity.ts, barSchedule.ts, structuralReport.ts, structuralPolicy.ts, StructuralCalculationRecord.tsx, the panel and result).
- Owner decision 2026-10-29: S-02, S-03 and S-13 go to milestone 2, so do them LAST. Order: S-01, S-14, then S-04 to S-12, then S-02, S-03, S-13.
- S-04 is a bounded linear static frame solver (direct stiffness method) proved against closed-form beam and portal-frame results computed by hand in the test; second-order only as a bounded P-delta with a stated limit. S-05 modal on a small lumped model; a spectrum only from a person-supplied table. S-06 to S-08 member checks as 'reproduces a calculation made with the equations and capacities you supplied' (no clause numbers, no capacity tables in code). S-09 to S-12: link forces to a verified member and load case; every result names its scope and refuses assets outside it (S-12 is mostly a scope gate).
- The scope rule: label 'Draft - not structural engineering sign-off' (see `structuralPolicy.ts`); never write safe, adequate, compliant.

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| S-01 | partial | Analytical model and connectivity | Nodes, releases and offsets reproduce intended load path |
| S-02 | partial | Materials, sections and member libraries | Selected values retain source and design units |
| S-03 | partial | Loads, combinations and mass | Applied load totals and combination factors reconcile |
| S-04 | gap | Linear and second-order analysis | Reference frame forces and displacements match independent results |
| S-05 | gap | Dynamic, seismic and wind studies | Modes, damping and hazard assumptions remain inspectable |
| S-06 | gap | Steel and cold-formed design | Utilization and governing checks match benchmark calculations |
| S-07 | gap | Reinforced and prestressed concrete | Reinforcement, serviceability and detailing remain traceable |
| S-08 | gap | Timber, masonry and composite design | Declared material method and limitations accompany results |
| S-09 | gap | Connections, base plates and anchors | Connection forces link to verified member/load case |
| S-10 | gap | Foundations and soil interaction | Bearing, settlement and pile assumptions match geotechnical inputs |
| S-11 | gap | Retaining structures and excavations | Stages and groundwater conditions bind each result |
| S-12 | gap | Bridges, tanks, towers and specialty assets | Selected solver scope explicitly supports the asset type |
| S-13 | partial | Fabrication detailing and reinforcement schedules | Marks, quantities and geometry reconcile issued drawings |
| S-14 | partial | Calculation reports and check signatures | Inputs, equations, units, solver version and reviewer are retained |

### 3.4 CX-D: Procurement and pricing research (P rows that are not blocked) (11 rows)

- Rows P-02, P-04 to P-10, P-12 to P-14. Owner decision 2026-10-28: there is NO live search credential, so everything is proved against fixtures and stubs; never call a paid API from a test; keys stay server or native only (P-09).
- The existing code is `src/studio/pricing/*` (ProcurementSection, PurchaseOrderSection, RfqSection, SupplierComparisonSection, PricingResearchPanel ...). Most of those files are listed by TICKED E rows (an edit expires twelve or more rows): build NEW modules in `src/studio/procurement/` and describe the one-line hook-in you need in your report; the chief makes the hook-in and the re-proofs in one batch.
- Suggested order: P-06 (an unknown price stays unknown, never zero), P-05 and P-07 (price basis, freshness, provenance), P-04 (variant matching), P-02, P-08 (review before a rate changes a cost: a pure state machine plus the existing apply flow), P-10, P-12 to P-14 (orders, alternates, receiving).

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| P-02 | partial | Supplier and regional filters | Results show selected country, supplier and search timestamp |
| P-04 | partial | Variant and product matching | Different grade/size/finish cannot silently substitute requested item |
| P-05 | partial | Price basis and availability | Ex-tax/inc-tax, pack size, stock and delivery conditions remain explicit |
| P-06 | partial | Missing and quoted-only prices | Unknown price remains unknown instead of zero or invented value |
| P-07 | partial | Price freshness and provenance | Each rate retains retrieval time, source URL and quoted currency |
| P-08 | partial | Review before rate application | Unreviewed research never changes project costs |
| P-09 | partial | Provider budgets and credentials | Secrets remain server/native-only and requests respect limits |
| P-10 | partial | Search cancellation and retry | Cancel stops application; rate limits retain existing data |
| P-12 | partial | Purchase orders and approvals | Only approved quantities/rates enter issued orders |
| P-13 | partial | Lead times, alternates and substitutions | Approved alternative retains original specification and decision |
| P-14 | partial | Receiving, returns and reconciliation | Ordered, delivered, returned and invoiced quantities reconcile |

### 3.5 CX-F: Set-out and phasing (SO-01 to SO-05, PH-02, PH-03) (7 rows)

- Rows SO-01 to SO-05 (set-out: bays, stock nesting, sheet and panel layout, true surface development, slope and clearance solver) and PH-02, PH-03 (demolition scheduling, tie-in matching).
- Existing code to read first: `src/studio/fencingBayLayout.test.ts`, `fencingStock.ts`, `fencingModel.ts`, `fencingRecipes.ts` and `engine/python/` (the Python engine is PINNED: never edit `engine/python/requirements.txt`; do not edit the plan-trace files). Run `node scripts/who-lists.mjs` on every fencing file before you touch it; prefer pure TypeScript modules in a NEW folder `src/studio/setout/`.
- A set-out result never rounds silently: say the remainder and what resolves it (the acceptance sentences ask for exactly that). PH-01 (element lifecycle status) belongs to wk-ph01; build PH-02 and PH-03 as new modules that read its records.

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| SO-01 | partial | Modular division and bay set-out | A run divides into bays within a maximum spacing and the remainder is resolved by a stated rule |
| SO-02 | gap | Stock nesting and cut-list packing | Required lengths pack into orderable stock with reported offcuts and no silent rounding |
| SO-03 | gap | Sheet, panel and roll layout | Surface elements set out for cover width, laps and staggered joints with cut waste reported |
| SO-04 | gap | True surface geometric development | Plan projections develop to true lengths and areas for a stated pitch, including unequal-pitch intersections |
| SO-05 | gap | Slope set-out and clearance solver | Stepping or raking is chosen against a stated threshold and resulting ground gaps are reported |
| PH-02 | gap | Demolition and strip-out scheduling | Removed work reports disposal, salvage and hazardous allowances separately from new work |
| PH-03 | gap | Existing interface and tie-in matching | Legacy profiles and tie-in points are recorded with any substitution mismatch disclosed |

### 3.6 CX-E: Later engines: G geospatial, Y yards, L landscape, O operations, J jobs, K knowledge, M manufacturing, W whole-life (111 rows)

- Eight whole categories with no engine yet (G geospatial, Y yards and infrastructure, L landscape, O operations, J jobs, K knowledge, M manufacturing, W whole-life). They are outside the launch scope, so they come last, but they are most of the remaining rows. Order inside the lane: G, Y, L (they share surfaces, CRS and cut/fill), O (asset register and handover), J and K (records and libraries), M and W.
- Pattern: one worksheet per category, built like `structural/` or `electrical/`: zod form, pure checks, bounded CSV importers, a report, a panel and a result component, tests beside each file, a `<name>Policy.ts` holding the scope rule and label ('Draft - ...'). Every acceptance sentence asks for an independent benchmark or fixture: write the expected values by hand in the test (G-03 closure, G-05 bearings, L-03 volumes, Y-01 stationing).
- WAVE W0 (a chief task, not yours): a new industry needs ids in `src/studio/industries/draftStorage.ts` (listed by ticked F-04, F-09, F-12, H-09, H-14) and a line in `src/studio/industries/industryChoice.ts` (listed only by the unticked U-02 package row), and a mount in the Estimate section. The chief makes ONE change that adds every planned id and a plug-in registry at once, then re-proves the expired rows in one batch. Until the chief writes W0-DONE in CODEX-COMMS.md Part 2, build and prove the ENGINES (pure code, unit tests, node probes against hand-computed fixtures) and write the panel as a component that is NOT mounted. Browser proof and any tick wait for W0-DONE. Do not edit draftStorage.ts or industryChoice.ts yourself.
- Be honest about size: a category of 14 rows lands as partial rows with executed benchmarks, not as 14 verified rows. A first useful delivery per category is: the engine for its first three rows, each with fixtures, red-before-green tests and a README that says what is not covered.

| Row | State | Requirement | Acceptance sentence |
|---|---|---|---|
| G-01 | gap | CRS, datum and geoid management | Known survey control transforms within stated tolerance |
| G-02 | gap | Survey points and coding | Point IDs, descriptions and units survive field-data import |
| G-03 | gap | Traverses and network adjustment | Closure and residuals match an independent benchmark |
| G-04 | gap | GNSS and total-station exchange | Supported observation metadata and quality flags persist |
| G-05 | gap | COGO and boundaries | Bearings, distances and closure reproduce the survey input |
| G-06 | gap | Terrain surfaces and breaklines | Triangulation respects boundaries, breaklines and holes |
| G-07 | gap | Contours and spot elevations | Labels and contours match the underlying surface |
| G-08 | gap | Point-cloud import and indexing | Large dataset streams with declared coordinate accuracy |
| G-09 | gap | Registration and control fitting | Residuals and excluded control points are reported |
| G-10 | gap | Scan-to-model review | Derived object retains source region and uncertainty |
| G-11 | gap | Drone imagery and orthophotos | Ground control and image resolution remain traceable |
| G-12 | gap | GIS layers and spatial queries | Attribute filters and spatial selections return known fixtures |
| G-13 | gap | Stakeout and machine-control export | Independent device/parser verifies coordinates and units |
| G-14 | gap | Change and deformation surveys | Time-stamped comparisons separate movement from registration error |
| Y-01 | gap | Road alignments and corridors | Stationing, profiles and sections reconcile corridor geometry |
| Y-02 | gap | Intersections and swept paths | Design vehicle envelope follows the selected path and assumptions |
| Y-03 | gap | Rail and transit infrastructure | Chainage, cant and clearance data remain version-bound |
| Y-04 | gap | Airports, ports and marine works | Asset-specific geometry and design criteria are explicit |
| Y-05 | gap | Water, sewer and utility networks | Connectivity, levels and asset IDs reconcile GIS and design |
| Y-06 | gap | Plant P&IDs and isometrics | Tags and line lists remain consistent across representations |
| Y-07 | gap | Piping stress and support design | Load cases and boundary conditions match checked solver inputs |
| Y-08 | gap | Mining, quarries and bulk materials | Survey surfaces and stockpile volumes retain survey dates |
| Y-09 | gap | Power generation and transmission | Equipment, routes and reviewed clearances remain traceable |
| Y-10 | gap | Telecom and linear utility corridors | Route changes update crossings, lengths and access constraints |
| Y-11 | gap | Warehouses and logistics yards | Vehicle movements, storage and pedestrian zones are inspectable |
| Y-12 | gap | Agricultural and rural infrastructure | Fencing, sheds, irrigation and access reconcile site records |
| Y-13 | gap | Temporary events and modular facilities | Reusable configuration retains load and installation reviews |
| Y-14 | gap | Brownfield retrofit and decommissioning | Existing/removed/new assets stay distinct with source evidence |
| L-01 | gap | Site constraints and setbacks | Mapped constraints remain visible in design and issue sheets |
| L-02 | gap | Grading and drainage design | Surface edits produce consistent slopes and catchments |
| L-03 | gap | Cut/fill and earthworks | Independent volumes reconcile existing and proposed surfaces |
| L-04 | gap | Planting and species schedules | Counts, spacing, maturity and stock sizes reconcile plans |
| L-05 | gap | Irrigation networks | Zones, demand and equipment link to checked hydraulic inputs |
| L-06 | gap | Hardscape and paving patterns | Edge cuts and net areas reconcile layout geometry |
| L-07 | gap | Retaining walls and terraces | Height/level changes update quantities and sections |
| L-08 | gap | Accessible paths and ramps | Slopes and landings report measured values against selected criteria |
| L-09 | gap | Street furniture and lighting | Location schedule matches placed assets |
| L-10 | gap | Arboriculture and tree protection | Surveyed trees retain condition, exclusion zone and decision history |
| L-11 | gap | Erosion, sediment and water-sensitive design | Staging and treatment assumptions remain recorded |
| L-12 | gap | Playgrounds, parks and sports facilities | Equipment clearances and maintenance needs are traceable |
| L-13 | gap | Habitat and biodiversity schedules | Habitat areas and stated assessment method remain inspectable |
| L-14 | gap | Landscape maintenance handover | Planting, irrigation and warranty records follow installed assets |
| O-01 | gap | Asset register and location hierarchy | Installed asset is findable by ID, space and system |
| O-02 | gap | O&M manuals and warranties | Exact asset links to current manual and warranty dates |
| O-03 | gap | Commissioning and practical completion | Open defects remain visible at handover |
| O-04 | gap | Preventive maintenance plans | Recurrence generates the correct due work orders |
| O-05 | gap | Reactive work orders | Request progresses through assignment, execution and verification |
| O-06 | gap | Condition inspection and history | Condition scores retain method, date and supporting evidence |
| O-07 | gap | Spare parts and maintenance inventory | Consumption links to work order and stock balance |
| O-08 | gap | QR/barcode field lookup | Scan resolves correct asset and permitted records |
| O-09 | gap | Space and occupancy management | Space changes reconcile floor area and assigned occupancy |
| O-10 | gap | Metering and performance trends | Time-series units, gaps and calibration are explicit |
| O-11 | gap | Sensor/BMS integrations | Disconnected or stale feed cannot appear current |
| O-12 | gap | Service contractors and SLAs | Escalations respect priority, business hours and contract |
| O-13 | gap | Lifecycle renewal and budgets | Replacement forecasts retain condition and cost assumptions |
| O-14 | gap | Decommissioning and disposal | Retired assets preserve records and disposal evidence |
| J-01 | gap | Client, site and contact records | Project links remain valid when contact details change |
| J-02 | gap | Brief and requirements register | Each requirement links to a responsible person and deliverable |
| J-03 | gap | Scope, exclusions and assumptions | Issued scope is immutable and changes are revisioned |
| J-04 | gap | Work breakdown and cost codes | Tasks, quantities and costs roll up without duplicates |
| J-05 | gap | Programme and dependencies | Date changes recalculate dependent tasks and reveal conflicts |
| J-06 | gap | Design deliverables and milestones | Overdue deliverables remain assigned and visible |
| J-07 | gap | Resources and capacity | Overallocated people and equipment are identifiable |
| J-08 | gap | Contracts and commitments | Approved scope and committed amount reconcile to supplier records |
| J-10 | gap | Procurement schedule | Required-on-site dates reconcile lead time and order status |
| J-11 | gap | Meeting decisions and actions | Decision links to affected document and assigned follow-up |
| J-12 | gap | Progress payment evidence | Claimed work links to approved measurement and period |
| J-13 | gap | Portfolio search and reporting | User only sees permitted jobs and correct aggregate totals |
| J-14 | gap | Closeout and lessons learned | Complete record archives and reopens with its issue history |
| K-01 | gap | Component and assembly libraries | Reuse preserves source, units and revision identity |
| K-02 | gap | Manufacturer product catalogues | Model/specification maps to an identifiable product |
| K-03 | gap | Detail and symbol libraries | Inserted detail retains attribution and discipline metadata |
| K-04 | gap | Organization naming conventions | Invalid drawing/asset names produce actionable validation |
| K-05 | gap | Classification mapping | Local codes map explicitly to selected classification systems |
| K-06 | gap | Specification clauses | Object properties link to the issued specification revision |
| K-07 | gap | Calculation templates | Inputs, formulas and validated range remain visible |
| K-08 | gap | Custom property sets | Type-safe fields survive import, duplication and export |
| K-09 | gap | Search and tags | Material, detail and project search returns permission-filtered results |
| K-10 | gap | Favourite tool palettes | User presets restore without changing project data |
| K-11 | gap | Library change control | Updating master content offers review before replacing instances |
| K-12 | gap | Content provenance and licensing | Restricted content cannot be silently redistributed |
| K-13 | partial | Training and contextual help | New user can complete a fixture workflow without hidden steps |
| K-14 | gap | Organization template portability | Import checks dependencies and conflicting identifiers |
| M-01 | gap | Parametric parts and feature history | Dimension change regenerates a valid part or explains failure |
| M-02 | gap | Assemblies, mates and interference | Assembly motion and collision checks match known fixtures |
| M-03 | gap | Tolerances and GD&T | Drawing annotations bind to intended datum and feature |
| M-04 | gap | Sheet metal and flat patterns | Bend allowance and unfolded dimensions match fabrication reference |
| M-05 | gap | Weldments and structural frames | Cut list reconciles lengths, end treatments and members |
| M-06 | gap | Joinery and cabinet manufacture | Panels, edging, hardware and drilling reconcile assembly |
| M-07 | gap | Part numbers, BOM and configurations | Variant BOM contains exactly the selected components |
| M-08 | gap | Nesting and stock optimization | Kerf, grain and remnants are respected in material yield |
| M-09 | gap | CAM toolpaths and posts | Independent simulation validates chosen machine/post combination |
| M-10 | gap | Additive manufacturing preparation | Wall limits, supports and build orientation are checked |
| M-11 | gap | Tooling, jigs and fixtures | Setup constraints and reference positions are documented |
| M-12 | gap | Weld maps and traceability | Weld procedure and inspection link to material and serial identity |
| M-13 | gap | Quality inspection and metrology | Measured deviations reconcile nominal geometry and tolerance |
| M-14 | gap | Engineering change and release | Released manufacturing package remains reproducible after changes |
| W-01 | gap | Energy modeling exchange | Geometry, zones and envelope properties reconcile source model |
| W-02 | gap | Thermal and operational simulation | Weather, occupancy and plant assumptions reproduce benchmark |
| W-03 | gap | Daylight, glare and solar studies | Location, time and optical assumptions are recorded |
| W-04 | gap | Natural ventilation and airflow | Openings and boundary conditions match checked scenario |
| W-05 | gap | Acoustic and vibration assessments | Declared model and frequency range accompany predictions |
| W-06 | gap | Embodied carbon and EPD mapping | Material quantities map to sourced factors and declared life stages |
| W-07 | gap | Lifecycle cost comparison | Discount, replacement and maintenance assumptions remain explicit |
| W-08 | gap | Circularity and material reuse | Reuse options retain recoverability and quality assumptions |
| W-09 | gap | Water consumption and reuse | Demand, supply and treatment assumptions balance |
| W-10 | gap | Climate and resilience scenarios | Scenario source and time horizon bind results |
| W-11 | gap | Design risk register | Risk links to owner, mitigation and unresolved assumptions |
| W-12 | gap | Hazard and emergency planning | Evacuation/access proposals remain linked to professional review |
| W-13 | gap | Performance targets and dashboards | Targets compare with attributable measured/calculated results |
| W-14 | gap | As-designed versus in-use review | Operational evidence compares against matching model revision |

## 4. Before your first command (preconditions)

1. INSTALLS: Daniel's rule (2026-10-26): no install of any package or tool, and no `npm ci` in a clone, without his explicit yes (say what, from where and why, then wait). The old Codex clones are dirty (codex-t2 has 800+ changed files): do not reuse or clean them. A new clone needs its own yes. If no yes is recorded in CODEX-COMMS.md Part 2 under INSTALL-APPROVALS, write
   one BLOCKED report asking for it and spend the wait on wave 0 reviews you can do by reading and running the repo's existing tests from a read-only look. Do not stall on this: reviews and designs do not need a build.
2. CLONE (after approval): `git clone C:/repos/xray-engine C:/repos/xray-engine-codex-<session letter>`, then `git checkout -b feature/<area>-<name> origin/codex/automatic-live-plan-trace-20261017`. The disk has room now (about 400 GB free), but keep to one clone per session and at most three sessions.
3. PORTS: yours are 8101 to 8119, one dev server per clone (`node scripts/with-app-env.mjs vite dev --host 127.0.0.1 --port 8101 --strictPort`). The Claude chats use 8121 to 8139; do not use those. Check a port first: it must refuse a connection.
4. TEMP AND TMP inside your clone for browser profiles; delete them after each run. Headless Chromium only (never a visible browser: it captured Daniel's cursor once). You own the processes you start: record owner, PID, creation time and command, stop each when its task ends, never leave one idle for over 10 minutes, and stop only after re-checking PID plus creation time plus command.
   Never stop a process you did not start (not 'all node', not another chat's server, not Looplet-main, not Codex-night jobs).
5. BOARD: `node scripts/coord/board.mjs status` at the start of every item, then `claim --chat codex-<session letter> --paths <folders or files> --plan "<what and why>" --branch <your branch>`, and `release --chat codex-<letter>` when you deliver. A claim older than 12 hours is marked STALE: that is NOT permission, write a WAITING report and do another item.
   The stale claim `codex-1` on `feature/exchange-i05-landxml-codex1-1031` (files `model.ts`, `ArchitectCadExchange.tsx` and I-05 proof folders) is an old Codex claim: release it with your own `release --chat codex-1` if it is yours, otherwise leave it.
6. FIRST REPORT: append STARTED to CODEX-COMMS.md Part 3 with your session letter, clone path, branch, port and the lane you start.

## 5. How to build and prove a row (the shape; do not skip steps)

1. REVIEW FIRST (wave 0, its own commit): read the register line, read the code, run it, compare, write what is true and what is missing. A review may leave the row where it is. Say which register words are out of date.
2. NEW MODULES, NOT EDITS: prefer new files (a new module, a new css file, a new test suite). Before you edit ANY existing file run `node scripts/who-lists.mjs <path>`: if it names ticked rows (or the pricing-rows package) the edit expires them and costs the chief a re-proof; the answer is almost always a new module with a one-line hook the chief makes later.
   Optional schema fields only: an old saved file must still validate and round-trip byte for byte (add a test with an old-shape file for every schema change).
3. TEST FIRST (H0): write the unit test, watch it fail, write the code, watch it pass, then BREAK the code on purpose (one line) and watch the test fail again; restore byte for byte (compare SHA-256) and keep the red log. The expected values in a test are hand-computed arithmetic written in the test, never copied from the code's own output.
4. NO NUMBERS FROM STANDARDS: never encode a value from a code, standard, price list or manufacturer catalogue that the repo does not already hold under licence. Take it from a table the person supplies (CSV through the bounded reader), with a source and an edition recorded next to it. Test tables are labelled `SYNTHETIC TEST TABLE - not a standard` with obviously fake numbers.
5. WORDS: a result says 'reproduces a calculation made with the values you supplied'. It never says safe, adequate, compliant, permitted, approved or verified-by-Jev. Silence is a defect: when something cannot be checked, say 'could not be checked' and why. Units are shown and never converted silently (metric by default, imperial as a person's choice: Daniel 2026-10-29).
6. PROOF PACKAGE (H1) under `proof/growth/<date>-<slug>/`: `README.md` (requirement, exact commit, what ran, what each capture shows, what was NOT verified, 'Decisions taken', 'Self-walk' = the edge cases you really tried: empty value, duplicate, very long text, a change that alters a total, paste twice, import twice, reload, Undo), the browser journey (headless Playwright, real pointer events, never `tap`, desktop 1280x800 and tablet 834x1112 only, a green run and a run against a deliberately broken build for each claim that matters, with a prediction written and committed BEFORE each red run;
   a prediction that misses is kept and corrected, never quietly rewritten), `REGISTER-TEXT.md` (see below), and one Pin line at the end of the README: `Pin: Code commit <full sha>. Code: <files>. Re-proof: <path to the README>`.
   Open every capture yourself before you cite it; say which ones you opened and which you relied on the checks for. Synthetic fixtures only: no customer plan, address, imagery or model. Proof text is ASCII (no smart quotes, no long dashes, no arrows). Phones are out of scope; if you take a 390x844 look say it is a look only.
   SIZE: a package stays under about 15 MB. Keep the green captures at both sizes and one capture per red run; do not commit repeated first-run captures, browser profiles, build output or node_modules. (Two packages in wave 122 were 120 MB and the repo feels it.)
7. REGISTER TEXT: you NEVER edit `PROFESSIONAL-A-Z-CHECKLIST.md` or any generated coverage file, and you NEVER tick a row. In each package write `REGISTER-TEXT.md`: one ASCII paragraph per row starting 'Update <date> (codex-<letter>, <lane>; this row stays partial; Jev review pending; ...)', stating exactly what was demonstrated and what was not, ending 'Code commit `<full sha>`. Code: `<path>`; `<path>`. Proof: `<path>`.'
   The chief pastes it into the register, ticks only what a whole acceptance sentence demonstrates, and says in the register that it did not re-run your browser journeys unless it did.
8. HONEST STATES: a row is verified only when its WHOLE acceptance sentence is demonstrated end to end by executed proof. Otherwise it is partial with the remaining boundary named in plain words. Honest partial rows are a good outcome; a wrong tick is the worst outcome. Jev review is pending: never write 'approved'. No production, native or hardware claim without that evidence.

## 6. Traps that cost hours (each one bit someone in this project)

- EXPIRY: a ticked row pins the files it lists. Changing one of them makes the row 'expired' and the chief cannot push. Tools: `node scripts/who-lists.mjs <path>` (which rows name a file; a reading aid) and, on your COMMITTED tree, `node scripts/proof-expiry.mjs` and `node scripts/proof-expiry.mjs --register` (the authorities: the first judges the pricing-rows package rows, the second the other ticked rows).
  Run both after you commit and before you deliver; paste the two summary lines in your report. Both must say 0 expired. They judge COMMITS: running them on an uncommitted tree proves nothing. Rows listed 'stale' that are partial are informational.
- RENAMED WORDS: when you change a label, a column header, a sentence or a box, search every harness under `proof/growth` for the old words. Expiry judges only TICKED rows, so the cited journeys of PARTIAL rows go stale unseen: the CSV column 'Quantity' became 'Quantity (m or m2 or ea per Unit)' and six cited journeys failed for weeks. Say 'journey updated for <what>' wherever a proof is a changed copy; keep the exact diff.
- THE MANIFEST: `node scripts/run-src-tests.mjs` refuses unless every test file is listed in `scripts/src-test-files.json`. For your gate run add your lines locally, then put the file back with `git checkout -- scripts/src-test-files.json` BEFORE you commit, and list the new suite paths (with test counts) in your report. The chief registers them. Never commit that file or `package.json`.
- `package.json` and `src/styles.css`, `src/studio/architect/ArchitectWorkspace.tsx`, `src/studio/industries/draftStorage.ts` are listed by ticked rows (or are hot): treat them as chief-owned.
- WINDOWS: a file `Foo.tsx` next to `foo.ts` breaks tsc and the dev page (case clash): run `npx tsc --noEmit` right after you add modules. A patch script that edits code through a shell heredoc loses regex backslashes: use your editor's exact-string edit, then read the diff. Check CRLF: the repo mixes line endings; do not reformat whole files.
- A REACT trap: a cleanup-only useEffect leaves a 'mounted' ref false after React hides and re-shows a tree (a button that does nothing). Dev servers serve edited modules late: when a break did not take effect (the page still ran the original text), the run is invalid, not green.
- THE REGISTER ROW TEXT may be wrong or even cut off (the U-11 row ends mid-sentence): trust the code, say so in your wave 0 review.
- GENERATED FILES: `public/industry-coverage/*`, `CLAUDE.md`'s countdown block and the planning files are regenerated by the chief's script. A conflict there is always the verified-row count: take the integration side.
- Do not weaken a test or a gate to get a pass. After three honest attempts record the failure verbatim in your report and move to the next item.

## 7. Gates and delivery

Gates, from your clone, one heavy job at a time, on the COMMITTED code: `npx tsc --noEmit`; `node scripts/run-src-tests.mjs` (with your manifest lines added locally, section 6); `npm run build`; `node --test --test-reporter=tap planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs`;
`node scripts/proof-expiry.mjs`; `node scripts/proof-expiry.mjs --register`. Quote the real output lines, not 'green'.

Delivery, per batch of 1 to 6 rows (stop adding scope at 100 changed files; never exceed 150):
1. Merge the newest integration tip into your branch with `git fetch origin codex/automatic-live-plan-trace-20261017` then `git merge --no-ff FETCH_HEAD` (never rebase). Re-run the gates after the merge.
2. Commit in this order: wave 0 review, then code and tests (H0), then proof (H1). Stage explicit paths only. Every git commit, merge or push command line ENDS with `# checkpoint: <label>` (a label you choose, not a permission). Never `git add -A`, `git add .`, `git reset --hard`, `git clean`, `git rebase`, `git stash` or a force push. No git worktrees (`git worktree add|move|lock|repair` are blocked).
3. Do NOT push to the shared folder or to `github`, and never commit to the integration branch. The chief fetches from your clone: name the branch, the tip sha and the clone path in your DELIVERED report. Release your board claims.
4. Append the DELIVERED report (format in CODEX-COMMS.md) and start the next batch at once from the new tip. Never wait for the merge. When the chief merges, its MERGED line appears in CODEX-COMMS.md Part 2 with the new tip; merge that tip into your branch before the next delivery.

## 8. Hard rules (each was set by Daniel or by the repo's own gates)

1. Stage explicit paths only; no worktrees; no rebase, reset --hard, clean, stash or force push. Feature branches `feature/<area>-<short-name>` from the integration tip; a folder has exactly one branch checked out, so never switch the branch of a folder another chat uses.
2. Never touch a path you did not change yourself in someone else's folder; never edit, restore, revert or stage another chat's files; never kill a process you did not start.
3. Ask Daniel before installing anything (npm, pnpm, pip, winget, choco, browser downloads, global tools, `npx -y`, `npm ci` in a clone). Do not edit `package.json`, `package-lock.json` or `engine/python/requirements.txt` to add a dependency.
4. Synthetic fixtures only in public proof; no secrets in the repo or in CODEX-COMMS.md; no paid API from a test.
5. Browser evidence at desktop 1280x800 and tablet 834x1112 only, headless, real pointer events, every capture inspected by you before you cite it.
6. Screenshot library (Daniel, 2026-10-31): file every non-duplicate capture with `node C:/repos/xray-coordination/shot-filer.mjs <folder-or-image> --row <ROW> --label <name> --apply` (without `--apply` it only previews).
7. Jev review is pending; never claim approval. No production, native or hardware claim. Do not claim broad completion.
8. After a Vibe launch run `git restore -- .gitignore`.

## 9. Owner decisions in force (Daniel; the full list is in `C:/repos/xray-coordination/FINISH-LINE.md` and the ROAD file)

- Launch scope: residential, commercial, architecture, engineering, electrical (2026-10-22). Free self-hosted sign-in is the account decision; there is no live search credential; there is no OCR (2026-10-28).
- Units: metric AND imperial, metric the default (2026-10-29). Stormwater stays m3/s. S-02, S-03 and S-13 are milestone 2. Keyboard point placement is wanted. A Unicode font is embedded in drawing PDFs.
- The ROAD file (`C:/repos/xray-coordination/ROAD-TO-375-2026-11-04.md`) holds the numbered owner questions (1 to 169 so far); none of them is yours to answer. If a question blocks you, write the conservative default you used and carry on.

## 10. Reporting, stop conditions, finishing

- Report only in CODEX-COMMS.md Part 3 (append at the END of the file; format there). Words: STARTED, HEARTBEAT (at least every 2 hours of work or at each commit batch), DELIVERED, BLOCKED, WAITING, FOUND (a defect outside your lane: describe it, do not fix it), OWNER-QUESTION (unnumbered; the chief numbers them), LANE-DONE, ALL-DONE.
- Read CODEX-COMMS.md Part 2 (the chief's orders) at the start of EVERY item, not only every wave. An order there wins over this file.
- A lane is done when every row in it is either partial with executed evidence and its boundary named, verified (by the chief), or BLOCKED with a reason. Do not write ALL-DONE until all six lanes are LANE-DONE. Honest numbers beat large numbers.
- If your queue runs dry, do not invent work in a Claude lane: write LANE-DONE and ask in a report for the next order.

## 11. Cheat sheet

```
node scripts/coord/board.mjs status | claim | release
node scripts/who-lists.mjs src/studio/industries/electrical/voltageDrop.ts   # which rows name a file
node scripts/register-status.mjs                                             # rows to go per category
npx tsc --noEmit ; node scripts/run-src-tests.mjs ; npm run build
node scripts/proof-expiry.mjs ; node scripts/proof-expiry.mjs --register    # on the COMMITTED tree
node --test --test-reporter=tap planning/professional-coverage/*.test.mjs planning/industry-work/coordination.test.mjs
```
