# X-Ray module checklist

Work one requirement at a time. The handoff below records what the team has proved locally. The inventory below it mirrors the [reviewed register](PROFESSIONAL-A-Z-CHECKLIST.md), where each requirement has its full acceptance criteria and evidence.

## Current module · P-09 Provider budgets and credentials

**Partial. The next handoff is to the integration chief.**

- [x] **Implementer and checker** — Prove that concurrent workers share a credit allowance, duplicate requests stay blocked after restart and missing usage keeps the original hold. [Budget and restart evidence](proof/growth/2026-12-04-p09-provider-budget/steps/P-09.md)
- [x] **Checker** — Identify the 18 source suites missing from the standard test command. [Missing suites](proof/growth/2026-12-04-p09-provider-budget/suite-registration.json)
- [x] **Repairer → same checker** — Supply the manifest repair and confirm that all 645 suites on disk are registered exactly once. [Patch verification](proof/growth/2026-12-04-p09-local-integration/receipt.json)
- [x] **Checker** — Run the standard source suite with both patches applied. All 17 batches finished with 6,649 passed, zero failed and one skipped. [Run receipt](proof/growth/2026-12-04-p09-stock-run/result.json)
- [x] **Local shipper** — Package both patches in local commit `7c89423e9`. The separate tested revision is `f41198539` on `feature/p09-checked-candidate-dec04`. [Local handoff](proof/growth/2026-12-04-p09-local-integration/README.md) · [Tested revision](proof/growth/2026-12-04-p09-stock-run/result.json)
- [ ] **Integration chief** — Integrate the checked changes and rerun the standard source suite on the shared revision.
- [ ] Prove tenant authorization before reserving credits. A cross-tenant request must leave the ledger unchanged and make zero supplier requests.
- [ ] Prove storage and retrieval of the provider credential through the native credential store.
- [ ] Compare charges against a live provider statement and reconcile outstanding credit holds. [Remaining acceptance work](proof/growth/2026-12-04-p09-provider-budget/steps/P-09.md)

## One module ahead · P-10 Search cancellation and retry

**Partial. The diagnostic is queued for Daniel’s fresh session.** The planner recorded the three cases in t3 at `e46bac129`, in `proof/growth/2026-12-04-p10-response-body-cancel/verify.mjs`.

- [x] **Planner** — Map cancellation before headers, cancellation during the response body and the fully received malformed-response control. [Handoff](FINISH-LINE-MAPPING-MASTER.md#one-module-work-queue)
- [ ] **Checker** — Cancel before headers. Confirm the socket closes and an explicit retry with a fresh request ID returns one candidate.
- [ ] **Checker** — Cancel during the response body. Confirm the socket closes and an explicit retry with a fresh request ID returns one candidate.
- [ ] **Checker** — Return a complete malformed HTTP 200 response. Confirm one POST, an invalid-response result and disabled retry.
- [ ] **Repairer → same checker** — If a case fails, record its expected and actual result, fix it and rerun it with the other two cases.
- [ ] **Local shipper** — Record the checked revision, command, results and remaining scope in the local commit.

At each handoff, tick the completed step and link its evidence. When the reviewed register changes, run `node scripts/module-todo.mjs` and commit the refreshed inventory with the handoff. Use `node scripts/module-todo.mjs --check` to detect drift.

## All requirements by module

<!-- module-register:start -->

**102 checked · 273 open · 375 requirements across 28 modules.**

| Register state | Rows |
| --- | ---: |
| dependency-blocked | 19 |
| failed | 1 |
| gap | 146 |
| partial | 107 |
| verified | 102 |

[A](#module-a) · [B](#module-b) · [C](#module-c) · [D](#module-d) · [E](#module-e) · [F](#module-f) · [G](#module-g) · [H](#module-h) · [I](#module-i) · [J](#module-j) · [K](#module-k) · [L](#module-l) · [M](#module-m) · [N](#module-n) · [O](#module-o) · [P](#module-p) · [Q](#module-q) · [R](#module-r) · [S](#module-s) · [T](#module-t) · [U](#module-u) · [V](#module-v) · [W](#module-w) · [X](#module-x) · [Y](#module-y) · [Z](#module-z) · [SO](#module-so) · [PH](#module-ph)

<a id="module-a"></a>

### A — Administration, accounts and access

0 of 14 checked.

- [ ] **A-01** Organization workspaces — dependency-blocked
- [ ] **A-02** Individual sign-in and sign-out — dependency-blocked
- [ ] **A-03** Staff invitations — dependency-blocked
- [ ] **A-04** Project roles — dependency-blocked
- [ ] **A-05** Document and field permissions — dependency-blocked
- [ ] **A-06** External guest access — dependency-blocked
- [ ] **A-07** Access revocation — dependency-blocked
- [ ] **A-08** Multi-factor and enterprise identity — dependency-blocked
- [ ] **A-09** Staff directory and teams — dependency-blocked
- [ ] **A-10** Audit trail — partial
- [ ] **A-11** Account recovery and offboarding — dependency-blocked
- [ ] **A-12** Regional settings — partial
- [ ] **A-13** Custom fields and classifications — gap
- [ ] **A-14** Organization templates — gap

<a id="module-b"></a>

### B — Backups, saving and project lifecycle

5 of 14 checked.

- [x] **B-01** Create and name projects — verified
- [ ] **B-02** Automatic save feedback — partial
- [x] **B-03** Save As and duplicate — verified
- [x] **B-04** Reopen recent projects — verified
- [ ] **B-05** Offline local storage — partial
- [ ] **B-06** Cross-device project storage — gap
- [x] **B-07** Archive and restore projects — verified
- [ ] **B-08** Recycle bin — partial
- [ ] **B-09** Portable complete backup — partial
- [x] **B-10** Backup integrity preview — verified
- [ ] **B-11** Crash and interrupted-write recovery — partial
- [ ] **B-12** Concurrent edit protection — partial
- [ ] **B-13** Storage failure recovery — partial
- [ ] **B-14** Migration and retention — partial

<a id="module-c"></a>

### C — CAD precision and drawing tools

8 of 14 checked.

- [ ] **C-01** Lines, polylines, arcs and circles — partial
- [ ] **C-02** Splines and curves — partial
- [x] **C-03** Object snaps and tracking — verified
- [x] **C-04** Numeric and relative entry — verified
- [x] **C-05** Coordinate systems and origins — verified
- [x] **C-06** Layers and visibility — verified
- [x] **C-07** Selection and properties — verified
- [ ] **C-08** Move, rotate, scale and copy — partial
- [x] **C-09** Offset, trim, extend and fillet — verified
- [x] **C-10** Blocks and reusable symbols — verified
- [ ] **C-11** Constraints and parameters — partial
- [ ] **C-12** Dimensions, leaders and text — partial
- [ ] **C-13** Hatches, lineweights and plot styles — partial
- [x] **C-14** Undo, redo and transaction history — verified

<a id="module-d"></a>

### D — Documents, sheets and drawing registers

14 of 15 checked.

- [x] **D-01** Multi-file and multi-page import — verified
- [x] **D-02** Sheet names and numbers — verified
- [x] **D-03** Add and duplicate drawing sheets — verified
- [x] **D-04** Remove with impact preview — verified
- [x] **D-05** Restore removed sheets — verified
- [x] **D-06** Reorder and group sheets — verified
- [x] **D-07** Title blocks and templates — verified
- [x] **D-08** Viewports and per-view scale — verified
- [x] **D-09** Drawing revisions and supersession — verified
- [x] **D-10** Revision overlay and slip-sheeting — verified
- [ ] **D-11** OCR and sheet indexing — partial
- [x] **D-12** Cross-sheet references and hyperlinks — verified
- [x] **D-13** Batch printing and issue sets — verified
- [x] **D-14** Bookmarks and saved views — verified
- [x] **D-15** Visual and vector revision delta — verified

<a id="module-e"></a>

### E — Estimation, pricing and commercial work

14 of 15 checked.

- [x] **E-01** Pricing workbook import — verified
- [x] **E-02** Column and worksheet mapping — verified
- [x] **E-03** Named price books and revisions — verified
- [x] **E-04** Currency, tax and effective dates — verified
- [x] **E-05** Unit and pack normalization — verified
- [ ] **E-06** Apply and remove a price book — partial
- [x] **E-07** Supplier quote comparison — verified
- [x] **E-08** Material, labour and plant build-ups — verified
- [x] **E-09** Waste, yield and productivity — verified
- [x] **E-10** Discount, margin and contingency — verified
- [x] **E-11** Tender alternates and scenarios — verified
- [x] **E-12** Escalation and exchange rates — verified
- [x] **E-13** Quote approval and issue — verified
- [x] **E-14** Cost-to-complete and variations — verified
- [x] **E-15** Preliminaries and site allowances — verified

<a id="module-f"></a>

### F — Field work, construction and site delivery

8 of 14 checked.

- [ ] **F-01** Offline field packages — partial
- [x] **F-02** RFIs — verified
- [x] **F-03** Submittals and shop drawing review — verified
- [x] **F-04** Daily site reports — verified
- [x] **F-05** Tasks and punch lists — verified
- [ ] **F-06** Inspection and test plans — partial
- [ ] **F-07** Photos, videos and geolocation — partial
- [x] **F-08** Field markups and as-built capture — verified
- [x] **F-09** Delivery docket and receiving — verified
- [ ] **F-10** Crew timesheets and productivity — partial
- [x] **F-11** Permits and safety observations — verified
- [x] **F-12** Temporary works and lift planning — verified
- [ ] **F-13** Progress quantities and claims — partial
- [ ] **F-14** Offline synchronization conflicts — partial

<a id="module-g"></a>

### G — Geospatial, surveying and reality capture

0 of 14 checked.

- [ ] **G-01** CRS, datum and geoid management — gap
- [ ] **G-02** Survey points and coding — gap
- [ ] **G-03** Traverses and network adjustment — gap
- [ ] **G-04** GNSS and total-station exchange — gap
- [ ] **G-05** COGO and boundaries — gap
- [ ] **G-06** Terrain surfaces and breaklines — gap
- [ ] **G-07** Contours and spot elevations — gap
- [ ] **G-08** Point-cloud import and indexing — gap
- [ ] **G-09** Registration and control fitting — gap
- [ ] **G-10** Scan-to-model review — gap
- [ ] **G-11** Drone imagery and orthophotos — gap
- [ ] **G-12** GIS layers and spatial queries — gap
- [ ] **G-13** Stakeout and machine-control export — gap
- [ ] **G-14** Change and deformation surveys — gap

<a id="module-h"></a>

### H — HVAC, hydraulics, plumbing and fire services

10 of 14 checked.

- [x] **H-01** Connected system topology — verified
- [x] **H-02** Duct routing and fittings — verified
- [ ] **H-03** Airflow and pressure calculations — partial
- [ ] **H-04** Heating and cooling loads — partial
- [ ] **H-05** Equipment selection schedules — partial
- [x] **H-06** Water supply and sanitary routing — verified
- [x] **H-07** Hydraulic networks and pumps — verified
- [x] **H-08** Stormwater and roof drainage — verified
- [x] **H-09** Sprinkler and hydrant systems — verified
- [x] **H-10** Gas and process services — verified
- [x] **H-11** Insulation and supports — verified
- [ ] **H-12** Plantroom access and coordination — partial
- [x] **H-13** Risers, schematics and schedules — verified
- [x] **H-14** Commissioning and balancing records — verified

<a id="module-i"></a>

### I — Interoperability, imports and integrations

4 of 14 checked.

- [x] **I-01** DXF import/export — verified
- [ ] **I-02** Native Windows DWG exchange — partial
- [ ] **I-03** IFC geometry and property exchange — partial
- [ ] **I-04** BCF issue exchange — partial
- [ ] **I-05** LandXML and civil exchange — partial
- [ ] **I-06** STEP, IGES and manufacturing exchange — gap
- [ ] **I-07** Point-cloud and GIS formats — partial
- [x] **I-08** PDF, image and vector export — verified
- [x] **I-09** Spreadsheet and tabular export — verified
- [x] **I-10** Referenced file management — verified
- [ ] **I-11** Connector authentication — dependency-blocked
- [ ] **I-12** Versioned API and webhooks — gap
- [ ] **I-13** Import preview and cancellation — partial
- [ ] **I-14** Compatibility and loss reports — partial

<a id="module-j"></a>

### J — Jobs, programmes and commercial administration

1 of 14 checked.

- [ ] **J-01** Client, site and contact records — gap
- [ ] **J-02** Brief and requirements register — gap
- [ ] **J-03** Scope, exclusions and assumptions — gap
- [ ] **J-04** Work breakdown and cost codes — gap
- [ ] **J-05** Programme and dependencies — gap
- [ ] **J-06** Design deliverables and milestones — gap
- [ ] **J-07** Resources and capacity — gap
- [ ] **J-08** Contracts and commitments — gap
- [x] **J-09** Change events and approvals — verified
- [ ] **J-10** Procurement schedule — gap
- [ ] **J-11** Meeting decisions and actions — gap
- [ ] **J-12** Progress payment evidence — gap
- [ ] **J-13** Portfolio search and reporting — gap
- [ ] **J-14** Closeout and lessons learned — gap

<a id="module-k"></a>

### K — Knowledge, libraries and reusable standards

0 of 14 checked.

- [ ] **K-01** Component and assembly libraries — gap
- [ ] **K-02** Manufacturer product catalogues — gap
- [ ] **K-03** Detail and symbol libraries — gap
- [ ] **K-04** Organization naming conventions — gap
- [ ] **K-05** Classification mapping — gap
- [ ] **K-06** Specification clauses — gap
- [ ] **K-07** Calculation templates — gap
- [ ] **K-08** Custom property sets — gap
- [ ] **K-09** Search and tags — gap
- [ ] **K-10** Favourite tool palettes — gap
- [ ] **K-11** Library change control — gap
- [ ] **K-12** Content provenance and licensing — gap
- [ ] **K-13** Training and contextual help — partial
- [ ] **K-14** Organization template portability — gap

<a id="module-l"></a>

### L — Landscape, land development and public realm

0 of 14 checked.

- [ ] **L-01** Site constraints and setbacks — gap
- [ ] **L-02** Grading and drainage design — gap
- [ ] **L-03** Cut/fill and earthworks — gap
- [ ] **L-04** Planting and species schedules — gap
- [ ] **L-05** Irrigation networks — gap
- [ ] **L-06** Hardscape and paving patterns — gap
- [ ] **L-07** Retaining walls and terraces — gap
- [ ] **L-08** Accessible paths and ramps — gap
- [ ] **L-09** Street furniture and lighting — gap
- [ ] **L-10** Arboriculture and tree protection — gap
- [ ] **L-11** Erosion, sediment and water-sensitive design — gap
- [ ] **L-12** Playgrounds, parks and sports facilities — gap
- [ ] **L-13** Habitat and biodiversity schedules — gap
- [ ] **L-14** Landscape maintenance handover — gap

<a id="module-m"></a>

### M — Manufacturing, mechanical design and fabrication

0 of 14 checked.

- [ ] **M-01** Parametric parts and feature history — gap
- [ ] **M-02** Assemblies, mates and interference — gap
- [ ] **M-03** Tolerances and GD&T — gap
- [ ] **M-04** Sheet metal and flat patterns — gap
- [ ] **M-05** Weldments and structural frames — gap
- [ ] **M-06** Joinery and cabinet manufacture — gap
- [ ] **M-07** Part numbers, BOM and configurations — gap
- [ ] **M-08** Nesting and stock optimization — gap
- [ ] **M-09** CAM toolpaths and posts — gap
- [ ] **M-10** Additive manufacturing preparation — gap
- [ ] **M-11** Tooling, jigs and fixtures — gap
- [ ] **M-12** Weld maps and traceability — gap
- [ ] **M-13** Quality inspection and metrology — gap
- [ ] **M-14** Engineering change and release — gap

<a id="module-n"></a>

### N — Networks, electrical, controls and communications

0 of 14 checked.

- [ ] **N-01** Single-line and circuit diagrams — partial
- [ ] **N-02** Electrical load schedules — partial
- [ ] **N-03** Cable sizing and voltage drop — partial
- [ ] **N-04** Protection and fault coordination — partial
- [ ] **N-05** Lighting layout and calculations — partial
- [ ] **N-06** Earthing and lightning protection — partial
- [ ] **N-07** Panel and switchboard schedules — partial
- [ ] **N-08** Cable tray and containment routes — partial
- [ ] **N-09** Controls, PLC and I/O schedules — partial
- [ ] **N-10** Telecommunications and fibre — partial
- [ ] **N-11** Security, CCTV and access systems — partial
- [ ] **N-12** Solar, batteries and EV charging — partial
- [ ] **N-13** Instrumentation and loop diagrams — partial
- [ ] **N-14** Testing and electrical handover — partial

<a id="module-o"></a>

### O — Operations, facilities and asset management

0 of 14 checked.

- [ ] **O-01** Asset register and location hierarchy — gap
- [ ] **O-02** O&M manuals and warranties — gap
- [ ] **O-03** Commissioning and practical completion — gap
- [ ] **O-04** Preventive maintenance plans — gap
- [ ] **O-05** Reactive work orders — gap
- [ ] **O-06** Condition inspection and history — gap
- [ ] **O-07** Spare parts and maintenance inventory — gap
- [ ] **O-08** QR/barcode field lookup — gap
- [ ] **O-09** Space and occupancy management — gap
- [ ] **O-10** Metering and performance trends — gap
- [ ] **O-11** Sensor/BMS integrations — gap
- [ ] **O-12** Service contractors and SLAs — gap
- [ ] **O-13** Lifecycle renewal and budgets — gap
- [ ] **O-14** Decommissioning and disposal — gap

<a id="module-p"></a>

### P — Procurement, products and pricing research

1 of 14 checked.

- [ ] **P-01** User-initiated Firecrawl search — dependency-blocked
- [ ] **P-02** Supplier and regional filters — partial
- [ ] **P-03** Structured product extraction — dependency-blocked
- [ ] **P-04** Variant and product matching — partial
- [ ] **P-05** Price basis and availability — partial
- [ ] **P-06** Missing and quoted-only prices — partial
- [ ] **P-07** Price freshness and provenance — partial
- [ ] **P-08** Review before rate application — partial
- [ ] **P-09** Provider budgets and credentials — partial
- [ ] **P-10** Search cancellation and retry — partial
- [x] **P-11** RFQ preparation and comparisons — verified
- [ ] **P-12** Purchase orders and approvals — partial
- [ ] **P-13** Lead times, alternates and substitutions — partial
- [ ] **P-14** Receiving, returns and reconciliation — partial

<a id="module-q"></a>

### Q — Quality, checking, compliance and proof

3 of 14 checked.

- [x] **Q-01** Requirement-to-evidence traceability — verified
- [ ] **Q-02** Smoke tests per delivered change — partial
- [x] **Q-03** Screenshot and code-diff proof — verified
- [ ] **Q-04** Model geometry validation — partial
- [ ] **Q-05** Information requirement checking — partial
- [ ] **Q-06** Clash and clearance checking — gap
- [ ] **Q-07** Drawing/model/quantity consistency — partial
- [ ] **Q-08** Engineering benchmark validation — gap
- [ ] **Q-09** Jurisdiction and edition register — partial
- [ ] **Q-10** Review and professional sign-off — partial
- [ ] **Q-11** Evidence integrity and reproducibility — partial
- [ ] **Q-12** Regression and adversarial tests — partial
- [ ] **Q-13** Release and installed-app verification — failed
- [x] **Q-14** Honest capability states — verified

<a id="module-r"></a>

### R — Review, visualization and coordination

10 of 14 checked.

- [x] **R-01** Orbit, pan, zoom and fit — verified
- [x] **R-02** Walk and fly navigation — verified
- [x] **R-03** Section boxes and clipping — verified
- [ ] **R-04** Visibility by discipline and phase — partial
- [x] **R-05** Source-linked 3D inspection — verified
- [x] **R-06** Roof and facade integrity — verified
- [x] **R-07** Materials, lighting and render views — verified
- [x] **R-08** Viewpoint snapshots — verified
- [ ] **R-09** Measurement in 3D — partial
- [x] **R-10** Markups and threaded issues — verified
- [ ] **R-11** Design options and comparisons — partial
- [x] **R-12** Federated model coordination — verified
- [x] **R-13** Client presentations and approval — verified
- [ ] **R-14** Image/video export and accessibility — partial

<a id="module-s"></a>

### S — Structural and specialist engineering

0 of 14 checked.

- [ ] **S-01** Analytical model and connectivity — partial
- [ ] **S-02** Materials, sections and member libraries — partial
- [ ] **S-03** Loads, combinations and mass — partial
- [ ] **S-04** Linear and second-order analysis — gap
- [ ] **S-05** Dynamic, seismic and wind studies — gap
- [ ] **S-06** Steel and cold-formed design — gap
- [ ] **S-07** Reinforced and prestressed concrete — gap
- [ ] **S-08** Timber, masonry and composite design — gap
- [ ] **S-09** Connections, base plates and anchors — gap
- [ ] **S-10** Foundations and soil interaction — gap
- [ ] **S-11** Retaining structures and excavations — gap
- [ ] **S-12** Bridges, tanks, towers and specialty assets — gap
- [ ] **S-13** Fabrication detailing and reinforcement schedules — partial
- [ ] **S-14** Calculation reports and check signatures — partial

<a id="module-t"></a>

### T — Takeoff, measurement and quantities

13 of 15 checked.

- [x] **T-01** Scale calibration per sheet — verified
- [x] **T-02** Separate axes and distorted scans — verified
- [x] **T-03** Lengths, perimeters and counts — verified
- [x] **T-04** Areas, holes and net deductions — verified
- [ ] **T-05** Volumes, slopes and elevations — partial
- [x] **T-06** Trade and work-package classification — verified
- [x] **T-07** Assembly breakdowns — verified
- [ ] **T-08** Duplicate detection and exclusions — partial
- [x] **T-09** Revision quantity comparison — verified
- [x] **T-10** Measurement source links — verified
- [x] **T-11** Stock lengths, packs and wastage — verified
- [x] **T-12** Manual, model and AI quantity provenance — verified
- [x] **T-13** Reconciliation and audit exports — verified
- [x] **T-14** Bulk edit, undo and recovery — verified
- [x] **T-15** Cost code and classification binding — verified

<a id="module-u"></a>

### U — Usability, performance and everyday flexibility

2 of 14 checked.

- [ ] **U-01** Role-specific workspace presets — partial
- [ ] **U-02** Search, command palette and shortcuts — partial
- [ ] **U-03** Resizable panels and saved layouts — partial
- [ ] **U-04** Large plan/model navigation — partial
- [ ] **U-05** Accessible focus, contrast and labels — partial
- [ ] **U-06** Touch and small-screen field use — partial
- [ ] **U-07** Multi-monitor and high-DPI desktop — partial
- [ ] **U-08** Progress, cancellation and background jobs — partial
- [ ] **U-09** Useful validation and empty states — partial
- [x] **U-10** Bulk operations and multi-selection — verified
- [ ] **U-11** Per-user preferences and units — partial
- [ ] **U-12** Localization and terminology — gap
- [ ] **U-13** Onboarding and sample isolation — partial
- [x] **U-14** Support diagnostics and recovery guidance — verified

<a id="module-v"></a>

### V — Versioning, collaboration and staff handoff

0 of 14 checked.

- [ ] **V-01** Named project versions — partial
- [ ] **V-02** Change comparisons — gap
- [ ] **V-03** Staff handoff package — partial
- [ ] **V-04** Selective package content — gap
- [ ] **V-05** Recipient and distribution list — dependency-blocked
- [ ] **V-06** Transmittals and receipts — dependency-blocked
- [ ] **V-07** Download links and expiry — dependency-blocked
- [ ] **V-08** Assignments and notifications — gap
- [ ] **V-09** Comments and review decisions — gap
- [ ] **V-10** Checkout/reservation and live collaboration — partial
- [ ] **V-11** Merge and conflict review — gap
- [ ] **V-12** Approval stages and issued status — gap
- [ ] **V-13** External consultant exchanges — gap
- [ ] **V-14** Organization boundaries and activity logs — dependency-blocked

<a id="module-w"></a>

### W — Whole-life performance, sustainability and risk

0 of 14 checked.

- [ ] **W-01** Energy modeling exchange — gap
- [ ] **W-02** Thermal and operational simulation — gap
- [ ] **W-03** Daylight, glare and solar studies — gap
- [ ] **W-04** Natural ventilation and airflow — gap
- [ ] **W-05** Acoustic and vibration assessments — gap
- [ ] **W-06** Embodied carbon and EPD mapping — gap
- [ ] **W-07** Lifecycle cost comparison — gap
- [ ] **W-08** Circularity and material reuse — gap
- [ ] **W-09** Water consumption and reuse — gap
- [ ] **W-10** Climate and resilience scenarios — gap
- [ ] **W-11** Design risk register — gap
- [ ] **W-12** Hazard and emergency planning — gap
- [ ] **W-13** Performance targets and dashboards — gap
- [ ] **W-14** As-designed versus in-use review — gap

<a id="module-x"></a>

### X — Extensibility, automation and AI assistance

7 of 14 checked.

- [ ] **X-01** Plugin and adapter boundaries — gap
- [x] **X-02** Versioned data schema — verified
- [ ] **X-03** Custom workflows and forms — gap
- [ ] **X-04** Rules and calculation extensions — gap
- [ ] **X-05** Batch processing queue — gap
- [x] **X-06** AI extraction from source plans — verified
- [x] **X-07** AI layout/design proposals — verified
- [x] **X-08** Voice and natural-language actions — verified
- [ ] **X-09** AI pricing research assistant — dependency-blocked
- [ ] **X-10** Tool permission and secret boundaries — partial
- [ ] **X-11** Usage limits and cost reporting — partial
- [x] **X-12** Human review and rejection — verified
- [x] **X-13** Automation provenance — verified
- [x] **X-14** Integration health and retries — verified

<a id="module-y"></a>

### Y — Yards, infrastructure, industrial and specialist assets

0 of 14 checked.

- [ ] **Y-01** Road alignments and corridors — gap
- [ ] **Y-02** Intersections and swept paths — gap
- [ ] **Y-03** Rail and transit infrastructure — gap
- [ ] **Y-04** Airports, ports and marine works — gap
- [ ] **Y-05** Water, sewer and utility networks — gap
- [ ] **Y-06** Plant P&IDs and isometrics — gap
- [ ] **Y-07** Piping stress and support design — gap
- [ ] **Y-08** Mining, quarries and bulk materials — gap
- [ ] **Y-09** Power generation and transmission — gap
- [ ] **Y-10** Telecom and linear utility corridors — gap
- [ ] **Y-11** Warehouses and logistics yards — gap
- [ ] **Y-12** Agricultural and rural infrastructure — gap
- [ ] **Y-13** Temporary events and modular facilities — gap
- [ ] **Y-14** Brownfield retrofit and decommissioning — gap

<a id="module-z"></a>

### Z — Zero-loss delivery, release and business continuity

2 of 14 checked.

- [x] **Z-01** Reproducible build identity — verified
- [ ] **Z-02** Desktop install and upgrade — gap
- [ ] **Z-03** Offline cold start — partial
- [ ] **Z-04** Web production parity — partial
- [ ] **Z-05** Dependency and license inventory — partial
- [ ] **Z-06** Security and tenant isolation — dependency-blocked
- [ ] **Z-07** Backup/restore disaster drill — partial
- [ ] **Z-08** Observability without secrets — partial
- [ ] **Z-09** Performance and resource limits — partial
- [ ] **Z-10** Rollback and forward compatibility — partial
- [ ] **Z-11** Support and incident handling — partial
- [ ] **Z-12** Proof expiry after changes — partial
- [x] **Z-13** Release notes and capability contract — verified
- [ ] **Z-14** Full working-day acceptance — gap

<a id="module-so"></a>

### SO — Set-out and discrete optimisation

0 of 5 checked.

- [ ] **SO-01** Modular division and bay set-out — partial
- [ ] **SO-02** Stock nesting and cut-list packing — gap
- [ ] **SO-03** Sheet, panel and roll layout — gap
- [ ] **SO-04** True surface geometric development — gap
- [ ] **SO-05** Slope set-out and clearance solver — gap

<a id="module-ph"></a>

### PH — Phasing, existing fabric and demolition

0 of 3 checked.

- [ ] **PH-01** Element lifecycle status — partial
- [ ] **PH-02** Demolition and strip-out scheduling — gap
- [ ] **PH-03** Existing interface and tie-in matching — gap

<!-- module-register:end -->
