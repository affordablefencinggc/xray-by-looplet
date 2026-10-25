# Topic 2 wave 0 review: electrical rows N-01 to N-14

Review date: 2026-10-25
Branch: feature/electrical-review
Baseline: 992c30c96ce8a6a4d4e3d70d426e2d69a4a4ef3e
Protection implementation commit: e028f18050e42eb7b65b24dea3404debebfa7a74

## Scope and method

Reviewed each N row against PROFESSIONAL-A-Z-CHECKLIST.md, the Topic 2 brief, the current electrical implementation, and its tests. Read the electrical form, result renderer, row-specific engines and importers. Ran every test file in src/studio/industries/electrical.

Command:
node --experimental-strip-types --test (Get-ChildItem src\studio\industries\electrical\*.test.ts | ForEach-Object { $_.FullName })

Result: 171 tests passed, 0 failed. These are local unit tests; this review did not run a new browser journey. Existing partial rows retain their earlier desktop and tablet evidence and all acceptance boundaries. No row is marked verified by this review.

## Row-by-row findings

- N-01 Single-line and circuit diagrams - partial remains accurate. circuitRegistry.ts compares a typed circuit list to typed drawing and schedule mentions by exact id and board. mentionImport.ts imports mentions from CSV with file and line sources, and the same identity check judges imported and typed mentions. There is no generated or editable single-line diagram. Tests: circuitRegistry.test.ts, mentionImport.test.ts, electricalForm.test.ts.
- N-02 Electrical load schedules - partial remains accurate. loadSchedule.ts sums connected load by board and applies only the diversity factors supplied for every circuit; a missing factor leaves demand Unknown. loadScheduleImport.ts imports load, board, way and optional diversity values with source lines; circuitBoardJoin.ts compares load assignments with board ways. Inputs are not classified as independently checked calculations, and there is no diagram or diversity rule. Tests: loadSchedule.test.ts, loadScheduleImport.test.ts, circuitBoardJoin.test.ts, electricalForm.test.ts.
- N-03 Cable sizing and voltage drop - partial remains accurate. voltageDrop.ts calculates the supplied mV/A/m, current, length and voltage inputs against the supplied limit, carrying source references. It selects no cable and contains no cable table or standard. Tests: voltageDrop.test.ts and electricalForm.test.ts.
- N-04 Protection and fault coordination - the gap description is stale. protectionCheck.ts exists and is wired into the electrical form and result view. It compares supplied design current, device rating, stated cable capacity and prospective fault level; it also requires a downstream device rating to be strictly below the named upstream device rating. Numeric operands require sourceReference values. The fixed ruleset label identifies code logic, not a device curve or input-table revision. The module reads no time-current curves, does not prove discrimination or back-up protection, does not check earth fault loop impedance, and does not select devices. Its tests cover thresholds, missing or mismatched relationships, upstream references, loops, strict schema validation and immutability. Keep the row partial, not gap or verified. Test: protectionCheck.test.ts, plus electricalForm.test.ts.
- N-05 Lighting layout and calculations - partial remains accurate. lightingCheck.ts applies the lumen method to supplied fixture lumens, room area, target and optional factors. Missing factors yield Unknown; the result is an average, not a layout or measured reference case. There is no fixture catalogue or photometric data. Tests: lightingCheck.test.ts and electricalForm.test.ts.
- N-06 Earthing and lightning protection - partial remains accurate. earthingCheck.ts compares supplied conductor size and electrode resistance against user-entered limits and compares required and recorded bond names as exact text. There is no lightning model or test-point model, and the limits are not linked to a reviewed document. Tests: earthingCheck.test.ts and electricalForm.test.ts.
- N-07 Panel and switchboard schedules - partial remains accurate. boardSchedule.ts counts used and spare ways and reports duplicate, out-of-range and multi-way assignments. boardImport.ts imports board way totals; loadScheduleImport.ts imports circuit, board, way and load rows; circuitBoardJoin.ts reconciles those records. Phases and equipment per way are absent, and nothing is read from a switchboard drawing. Tests: boardSchedule.test.ts, boardImport.test.ts, loadScheduleImport.test.ts, circuitBoardJoin.test.ts, electricalForm.test.ts.
- N-08 Cable tray and containment routes - partial remains accurate. containmentRoute.ts totals supplied route segments and allowance, sums routes in series for each listed circuit, and rounds the order length up to a whole metre. containmentImport.ts imports those supplied lengths. Routes are not drawn or measured from a plan; fill, clearance, support spacing and bend radius are absent. Tests: containmentRoute.test.ts, containmentImport.test.ts, electricalForm.test.ts.
- N-09 Controls, PLC and I/O schedules - gap remains accurate for this specific capability. The electrical module has no tag, device, terminal or channel schedule, duplicate or unmapped checks, or CSV importer for these records. Other electrical checks now exist, so the old statement that no electrical engine exists is false. No applicable engine term or module was found in the electrical module or host.
- N-10 Telecommunications and fibre - gap remains accurate for this specific capability. There is no ports, fibres, splices or loss-budget schedule or importer in the electrical module. The old statement that electrical only exists as a trade label is false. No applicable engine term or module was found in the electrical module or host.
- N-11 Security, CCTV and access systems - gap remains accurate for this specific capability. There is no electrical device coverage schedule or model separating coverage records from restricted credentials. The old statement that no electrical engine exists is false. No applicable engine term or module was found in the electrical module or host.
- N-12 Solar, batteries and EV charging - partial remains accurate. energySystemCheck.ts compares supplied string voltage and array power with supplied inverter limits, reports the DC/AC ratio, calculates usable battery energy from the supplied fraction, and compares charger load only when simultaneity is supplied. There are no equipment libraries, temperature derivation, connection rules or standards. Tests: energySystemCheck.test.ts, electricalEnergyForm.test.ts, electricalForm.test.ts.
- N-13 Instrumentation and loop diagrams - gap remains accurate for this specific capability. There is no tag or loop register, diagram, or change propagation through documents in the electrical module. The old statement that no electrical engine exists is false. No applicable engine term or module was found in the electrical module or host.
- N-14 Testing and electrical handover - partial remains accurate. testHandover.ts checks required tests against supplied limits and units, instrument calibration dates, and the latest result for each exact circuit and test name. testResultImport.ts imports supplied results with file and line sources. Results link to a typed circuit id, not an installed equipment record or revision; there is no tester-specific connection or certificate. Tests: testHandover.test.ts, testResultImport.test.ts, electricalTestRecordsForm.test.ts.

## Register correction required

The register must reflect these findings:

1. N-04 changes from gap to partial and replaces the obsolete statement that no electrical engine exists. The partial boundary is the supplied-figure comparison above; device curves, revision-bound curve data, discrimination, back-up protection, fault-loop impedance and device selection remain absent. Keep the no-standard, no-qualified-review and no-safety/compliance claims explicit.
2. N-09, N-10, N-11 and N-13 stay gap, but each generic paragraph claiming that no electrical engine exists and that electrical is only a trade label must be replaced with a row-specific description of the absent capability above.
3. Topic 2 assigns N-09, N-10, N-11 and N-13 to its Wave 6. Remove the outdated POST-V1-BACKLOG marker so these rows match the authorized Topic 2 scope.
4. N-01, N-02, N-03, N-05, N-06, N-07, N-08, N-12 and N-14 retain their current partial states and stated remaining boundaries.

No standards or manufacturer values were added. Nothing in this review establishes engineering sign-off, safety, permission or compliance. No production, native or hardware claim is made.

## Register corrections applied

The N-04 row now reflects the implemented supplied-value checks and names the remaining version-bound curve and coordination limits. N-09, N-10, N-11 and N-13 remain gaps for their specific capabilities; their descriptions no longer claim the whole electrical module is absent or that electrical is only a takeoff label. The obsolete POST-V1-BACKLOG wording was removed because Topic 2 assigns these rows to Wave 4 or Wave 6. All other Topic 2 row states and boundaries remain unchanged.

No standards or manufacturer values were added. Nothing in this review establishes engineering sign-off, safety, permission or compliance. No production, native or hardware claim is made.