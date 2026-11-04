import assert from "node:assert/strict";
import test from "node:test";
import { electricalCircuitRenameError, renameElectricalCircuit } from "./electricalCircuitRename.ts";
import {
  calculateElectricalForm,
  evaluateVoltageDropSection,
  createEmptyElectricalTestRequirement,
  createEmptyElectricalTestResult,
  createEmptyElectricalControlsIoEntry,
  createEmptyElectricalSecurityCoverageEntry,
  createEmptyElectricalTelecomPort,
  createEmptyElectricalTelecomFibre,
  createEmptyElectricalTelecomSplice,
  createEmptyElectricalInstrumentationTag,
  createEmptyElectricalInstrumentationLoop,
  createEmptyElectricalInstrumentationDocumentReference,
  createEmptyElectricalAssignment,
  createEmptyElectricalBoard,
  createEmptyElectricalContainmentRoute,
  createEmptyElectricalIdentityCircuit,
  createEmptyElectricalIdentityDocument,
  createEmptyElectricalIdentityAlias,
  createEmptyElectricalIdentityReference,
  createEmptyElectricalContainmentSegment,
  createEmptyElectricalFixtureType,
  createEmptyElectricalLightingFixtureTable,
  createEmptyElectricalRoom,
  createEmptyElectricalBond,
  createEmptyElectricalEarthingCircuit,
  createEmptyElectricalElectrode,
  createEmptyElectricalProtectionCircuit,
  createEmptyElectricalProtectionDevice,
  createEmptyElectricalProtectionCurveTable,
  createEmptyElectricalProtectionFaultAssumptionSet,
  createEmptyElectricalForm,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  electricalFormSchema,
  evaluateElectricalForm,
  protectionCurveTableIsStale,
  snapshotProtectionCurveTable,
  protectionFaultAssumptionSetIsStale,
  snapshotProtectionFaultAssumptionSet,
  type ElectricalForm,
} from "./electricalForm.ts";

const ref = "Synthetic cable table, revision A";
const op = (value: string, sourceReference = ref) => ({ value, sourceReference });
const syntheticEarthingCriteriaDocument = () => ({
  documentId: "SYNTH-DESIGN-1",
  title: "Synthetic earthing criteria",
  revision: "A",
  sourceReference: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard",
  reviewStatus: "reviewed" as const,
  reviewerReference: "SYNTHETIC-REVIEWER-1",
  reviewedOn: "2026-10-30",
});
const faultAssumptionSet = {
  ...createEmptyElectricalProtectionFaultAssumptionSet(),
  setId: "SYNTHETIC-FAULT-ASSUMPTIONS",
  revision: "REV-A",
  sourceReference: "SYNTHETIC TEST FAULT ASSUMPTIONS - not a design reference",
};
const voltageRun = (over: Partial<ReturnType<typeof createEmptyElectricalVoltageRun>> = {}) => ({
  circuitId: "C1", nominalVoltageV: op("230"), loadCurrentA: op("20"), routeLengthM: op("50"), cableMvPerAmpM: op("4"), maxDropPercent: op("5"), ...over,
  powerFactor: over.powerFactor ?? { value: "", sourceReference: "" },
});
const form = (over: Partial<ElectricalForm> = {}): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], protectionFaultAssumptionSet: faultAssumptionSet, ...over });

test("N-12 form accepts sourced zero battery usability and charger simultaneity", () => {
  const evaluation = evaluateElectricalForm(form({
    energyBatteries: [{ batteryId: "BAT-SYN-1", nominalCapacityKwh: op("10", "SYNTHETIC BATTERY BASIS, revision A"), usableFraction: op("0", "SYNTHETIC USABLE FRACTION, revision A") }],
    energyChargers: [{ chargerId: "EV-SYN-1", ratedKw: op("7.4", "SYNTHETIC CHARGER BASIS, revision A") }],
    chargerSupplyKw: op("10", "SYNTHETIC SUPPLY BASIS, revision A"),
    chargerSimultaneity: op("0", "SYNTHETIC SIMULTANEITY BASIS, revision A"),
  }));
  assert.equal(evaluation.error, "");
  assert.equal(evaluation.result?.energySystem?.batteries[0]?.usableKwh, 0);
  assert.equal(evaluation.result?.energySystem?.chargerLoadKw, 0);
  assert.deepEqual(evaluation.result?.energySystem?.issues, []);
});

test("voltage-drop section names every missing source reference and calculates independently", () => {
  const incomplete = voltageRun({
    circuitId: "RG1",
    nominalVoltageV: op("400", ""),
    loadCurrentA: op("10.4", ""),
    routeLengthM: op("32", ""),
    cableMvPerAmpM: op("5.0", ""),
    maxDropPercent: op("5", ""),
  });
  const refused = evaluateVoltageDropSection([incomplete]);
  assert.equal(refused.result, null);
  for (const label of ["Nominal voltage (V)", "Load current (A)", "Route length (m)", "Cable drop (mV per amp per metre)", "Allowed drop (% of nominal)"]) {
    assert.ok(refused.error.includes(label));
  }
  assert.equal((refused.error.match(/source reference/g) ?? []).length, 5);

  const supplied = { ...incomplete };
  for (const key of ["nominalVoltageV", "loadCurrentA", "routeLengthM", "cableMvPerAmpM", "maxDropPercent"] as const) {
    supplied[key] = { ...supplied[key], sourceReference: "Typed by me from the cable data sheet" };
  }
  const calculated = evaluateVoltageDropSection([supplied]);
  assert.equal(calculated.error, "");
  assert.equal(calculated.result?.runs[0].dropV, 1.664);
  assert.equal(calculated.result?.runs[0].dropPercent, 0.416);
});

test("N-01 renames refuse local record collisions but blank rows can adopt their ids", () => {
  const registered = { ...createEmptyElectricalIdentityCircuit(), circuitId: "LGT-1", boardId: "DB-1", description: "Synthetic light", sourceReference: "Synthetic register row" };
  const collisionPatches: Partial<ElectricalForm>[] = [
    { loads: [{ ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1" }] },
    { assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LGT-2", boardId: "DB-1", wayNumber: "1" }] },
    { voltageRuns: [voltageRun({ circuitId: "LGT-2" })] },
    { protectionCircuits: [{ ...createEmptyElectricalProtectionCircuit(), circuitId: "LGT-2" }] },
    { protectionDevices: [{ ...createEmptyElectricalProtectionDevice(), circuitId: "LGT-2" }] },
    { earthingCircuits: [{ ...createEmptyElectricalEarthingCircuit(), circuitId: "LGT-2" }] },
    { testRequirements: [{ ...createEmptyElectricalTestRequirement(), circuitId: "LGT-2" }] },
    { testResults: [{ ...createEmptyElectricalTestResult(), circuitId: "LGT-2" }] },
    { containmentRoutes: [{ ...createEmptyElectricalContainmentRoute(), circuitIds: "LGT-2" }] },
    { identityReferences: [{ ...createEmptyElectricalIdentityReference(), documentId: "SYNTH-DWG-1", circuitId: "LGT-2", boardId: "DB-1", importedFromCsv: false }] },
  ];
  for (const patch of collisionPatches) {
    const current = form({ ...patch, identityCircuits: [registered] });
    const refusal = electricalCircuitRenameError(current, 0, "LGT-1", "lgt-2");
    assert.match(refusal ?? "", /already appears|already exists/i);
    assert.match(refusal ?? "", /remove or rename one of the rows/i);
    assert.strictEqual(renameElectricalCircuit(current, 0, "LGT-1", "lgt-2"), current);

    const newRow = form({ ...patch, identityCircuits: [createEmptyElectricalIdentityCircuit()] });
    const adopted = renameElectricalCircuit(newRow, 0, "", "LGT-2");
    assert.equal(electricalCircuitRenameError(newRow, 0, "", "LGT-2"), null);
    assert.deepEqual(adopted, {
      ...newRow,
      calculated: false,
      identityCircuits: [{ ...newRow.identityCircuits[0], circuitId: "LGT-2" }],
    });
  }

  const duplicateNewRow = form({ identityCircuits: [createEmptyElectricalIdentityCircuit(), registered] });
  assert.match(electricalCircuitRenameError(duplicateNewRow, 0, "", "lgt-1") ?? "", /exists in the circuit list/i);
  assert.strictEqual(renameElectricalCircuit(duplicateNewRow, 0, "", "lgt-1"), duplicateNewRow);

  const persisted = electricalFormSchema.parse(JSON.parse(JSON.stringify(form({ identityCircuits: [registered], loads: [{ ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1" }] }))));
  assert.match(electricalCircuitRenameError(persisted, 0, "LGT-1", "LGT-2") ?? "", /remove or rename one of the rows/i);
});

test("N-01 circuit id duplicates compare without case but imported mentions remain external facts", () => {
  const registered = { ...createEmptyElectricalIdentityCircuit(), circuitId: "PMP-1", boardId: "DB-1", description: "Synthetic pump", sourceReference: "Synthetic register row" };
  const caseCollision = form({ identityCircuits: [registered], loads: [{ ...createEmptyElectricalLoad(), circuitId: "pMp-3", boardId: "DB-1" }] });
  assert.match(electricalCircuitRenameError(caseCollision, 0, "PMP-1", "PMP-3") ?? "", /remove or rename one of the rows/i);
  const registryCollision = form({ identityCircuits: [registered, { ...createEmptyElectricalIdentityCircuit(), circuitId: "pmp-3", boardId: "DB-1", description: "Synthetic duplicate", sourceReference: "Synthetic register row 2" }] });
  assert.match(electricalCircuitRenameError(registryCollision, 0, "PMP-1", "PMP-3") ?? "", /remove or rename one of the rows/i);
  const importedMention = form({ identityCircuits: [registered], identityReferences: [{ ...createEmptyElectricalIdentityReference(), documentId: "SYNTH-DWG-1", circuitId: "PMP-3", boardId: "DB-1", importedFromCsv: true, sourceReference: "Imported from SYNTH-DWG.csv, line 2" }] });
  assert.equal(electricalCircuitRenameError(importedMention, 0, "PMP-1", "PMP-3"), null);
  const renamed = renameElectricalCircuit(importedMention, 0, "PMP-1", "PMP-3");
  assert.equal(renamed.identityCircuits[0].circuitId, "PMP-3");
  assert.equal(renamed.identityReferences[0].circuitId, "PMP-3");
});

test("N-01 case-only re-casing updates the selected circuit's linked records", () => {
  const current = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LGT-2", boardId: "DB-1", description: "Synthetic light", sourceReference: "Synthetic register row" }],
    loads: [{ ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1" }],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LGT-2", boardId: "DB-1", wayNumber: "1" }],
    containmentRoutes: [{ ...createEmptyElectricalContainmentRoute(), routeId: "R-1", circuitIds: "LGT-2" }],
    identityReferences: [
      { ...createEmptyElectricalIdentityReference(), documentId: "SYNTH-DWG-1", circuitId: "LGT-2", boardId: "DB-1", importedFromCsv: false },
      { ...createEmptyElectricalIdentityReference(), documentId: "SYNTH-DWG-2", circuitId: "LGT-2", boardId: "DB-1", importedFromCsv: true, sourceReference: "Imported from SYNTH-DWG.csv, line 2" },
    ],
    calculated: true,
  });
  assert.equal(electricalCircuitRenameError(current, 0, "LGT-2", "lgt-2"), null);
  const recased = renameElectricalCircuit(current, 0, "LGT-2", "lgt-2");
  assert.equal(recased.identityCircuits[0].circuitId, "lgt-2");
  assert.equal(recased.loads[0].circuitId, "lgt-2");
  assert.equal(recased.assignments[0].circuitId, "lgt-2");
  assert.equal(recased.containmentRoutes[0].circuitIds, "lgt-2");
  assert.equal(recased.identityReferences[0].circuitId, "lgt-2");
  assert.equal(recased.identityReferences[1].circuitId, "LGT-2", "imported mention stays as a source fact");
  assert.equal(recased.calculated, false);
});

test("N-01 ambiguous duplicate row can adopt its same-board schedule id without changing records", () => {
  const duplicate = { ...createEmptyElectricalIdentityCircuit(), circuitId: "pmp-3", boardId: "DB-1", description: "Synthetic pump", sourceReference: "Synthetic register row" };
  const otherDuplicate = { ...createEmptyElectricalIdentityCircuit(), circuitId: "PMP-3", boardId: "DB-1", description: "Synthetic duplicate", sourceReference: "Synthetic register row 2" };
  const current = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "KIT-1", boardId: "DB-1", description: "Synthetic kitchen", sourceReference: "Synthetic row 1" }, duplicate, otherDuplicate],
    loads: [{ ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1" }],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LGT-2", boardId: "DB-1", wayNumber: "2" }],
    calculated: true,
  });
  const loadsBefore = structuredClone(current.loads);
  const assignmentsBefore = structuredClone(current.assignments);
  assert.equal(electricalCircuitRenameError(current, 1, "pmp-3", "LGT-2"), null);
  const recovered = renameElectricalCircuit(current, 1, "pmp-3", "LGT-2");
  assert.equal(recovered.identityCircuits[1].circuitId, "LGT-2");
  assert.equal(recovered.identityCircuits[2].circuitId, "PMP-3");
  assert.deepEqual(recovered.loads, loadsBefore);
  assert.deepEqual(recovered.assignments, assignmentsBefore);
  assert.equal(recovered.calculated, false);
});

test("N-01 voltage-drop refusal names Run 2 when Run 1 is blank", () => {
  const secondRun = { ...createEmptyElectricalVoltageRun(), circuitId: "C2" };
  const result = evaluateElectricalForm(form({ voltageRuns: [createEmptyElectricalVoltageRun(), secondRun] }));
  assert.equal(result.result, null);
  assert.match(result.error, /Run 2 nominal voltage: enter the value/);
  assert.doesNotMatch(result.error, /Run 1/);
});
test("an empty worksheet reports nothing at all, not a zero", () => {
  const result = calculateElectricalForm(createEmptyElectricalForm());
  assert.deepEqual(result, { voltageDrop: null, loadSchedule: null, boardSchedule: null, controlsIo: null, telecom: null, instrumentationLoop: null, security: null, lighting: null, protection: null, earthing: null, testHandover: null, energySystem: null, containment: null, circuitBoardJoin: null, circuitIdentity: null, singleLineDiagram: null });
});

test("N-13 form checks sourced tag, loop and document rows as an unverified draft", () => {
  const tag = (tagId: string, device: string) => ({ ...createEmptyElectricalInstrumentationTag(), tagId, device, area: "Tank A", sourceReference: "Synthetic instrument list, revision A" });
  const loop = { ...createEmptyElectricalInstrumentationLoop(), loopId: "L-101", fromTag: "LT-101", toTag: "FV-101", description: "Level control", sourceReference: "Synthetic loop sheet, revision A" };
  const reference = { ...createEmptyElectricalInstrumentationDocumentReference(), tagId: "LT-101", documentId: "PID-SYN-01", revision: "A", lineNumber: "12", lineText: "LT-101 starts the level loop.", sourceReference: "Synthetic P&ID, revision A, line 12" };
  const result = calculateElectricalForm(form({ instrumentationTags: [tag("LT-101", "Level transmitter"), tag("FV-101", "Control valve")], instrumentationLoops: [loop], instrumentationDocumentReferences: [reference] }));
  assert.equal(result.instrumentationLoop?.status, "draft-unverified");
  assert.equal(result.instrumentationLoop?.verifiedQuoteEligible, false);
  assert.equal(result.instrumentationLoop?.consistent, true);
  assert.deepEqual(result.instrumentationLoop?.issues, []);
  const unresolved = calculateElectricalForm(form({ instrumentationTags: [tag("LT-101", "Level transmitter")], instrumentationLoops: [{ ...loop, toTag: "UNKNOWN-1" }], instrumentationDocumentReferences: [reference] }));
  assert.ok(unresolved.instrumentationLoop?.issues.some(issue => issue.kind === "unresolved-instrumentation-loop-tag"));
  assert.equal(calculateElectricalForm(form()).instrumentationLoop, null);
});

test("older electrical drafts default the instrumentation lists to empty", () => {
  const older = { ...createEmptyElectricalForm() } as unknown as Record<string, unknown>;
  delete older.instrumentationTags;
  delete older.instrumentationLoops;
  delete older.instrumentationDocumentReferences;
  const parsed = electricalFormSchema.parse(older);
  assert.deepEqual(parsed.instrumentationTags, []);
  assert.deepEqual(parsed.instrumentationLoops, []);
  assert.deepEqual(parsed.instrumentationDocumentReferences, []);
});

test("N-09 controls I/O mappings calculate as exact, sourced, unverified rows", () => {
  const mapping = { ...createEmptyElectricalControlsIoEntry(), tag: "AI-101", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "AI-SYN-01", sourceReference: "Synthetic controls schedule, revision A" };
  const result = calculateElectricalForm(form({ controlsIoEntries: [mapping] }));
  assert.equal(result.controlsIo?.entries[0].tag, "AI-101");
  assert.equal(result.controlsIo?.entries[0].sourceReference, mapping.sourceReference);
  assert.equal(result.controlsIo?.status, "draft-unverified");
  assert.equal(result.controlsIo?.verifiedQuoteEligible, false);
  const incomplete = calculateElectricalForm(form({ controlsIoEntries: [{ ...mapping, terminal: "" }] }));
  assert.equal(incomplete.controlsIo?.issues[0].kind, "incomplete-control-tag-mapping");
  assert.deepEqual(calculateElectricalForm(form()).controlsIo, null);
});
test("N-10 form joins sourced telecom records and supplied loss inputs into an unverified budget", () => {
  const portA = { ...createEmptyElectricalTelecomPort(), portId: "P-01", deviceId: "SW-1", sourceReference: "Synthetic port list, row 2" };
  const portB = { ...createEmptyElectricalTelecomPort(), portId: "P-02", deviceId: "SW-2", sourceReference: "Synthetic port list, row 3" };
  const fibre = {
    ...createEmptyElectricalTelecomFibre(), fibreId: "F-01", fromPortId: "P-01", toPortId: "P-02",
    lengthKm: op("2.5", "Synthetic route table, row 4"), sourceReference: "Synthetic fibre register, row 4",
  };
  const splice = { ...createEmptyElectricalTelecomSplice(), spliceId: "S-01", fibreId: "F-01", sourceReference: "Synthetic splice list, row 2" };
  const result = calculateElectricalForm(form({
    telecomPorts: [portA, portB], telecomFibres: [fibre], telecomSplices: [splice],
    telecomLossDbPerKm: op("0.2", "Synthetic loss table, per km"),
    telecomLossDbPerSplice: op("0.05", "Synthetic loss table, per splice"),
  }));
  assert.equal(result.telecom?.status, "draft-unverified");
  assert.equal(result.telecom?.verifiedQuoteEligible, false);
  assert.equal(result.telecom?.lossBudgets[0].totalLossDb, 2.5 * 0.2 + 1 * 0.05);
  assert.equal(result.telecom?.lossBudgets[0].spliceSourceReferences[0], splice.sourceReference);
  assert.equal(result.telecom?.fibres[0].sourceReference, fibre.sourceReference);
  const unresolved = calculateElectricalForm(form({
    telecomPorts: [portA], telecomFibres: [fibre], telecomSplices: [splice],
    telecomLossDbPerKm: op("0.2", "Synthetic loss table, per km"),
    telecomLossDbPerSplice: op("0.05", "Synthetic loss table, per splice"),
  }));
  assert.equal(unresolved.telecom?.lossBudgets.length, 0);
  assert.ok(unresolved.telecom?.issues.some((issue) => issue.kind === "unresolved-telecom-fibre-port"));
  assert.deepEqual(calculateElectricalForm(form()).telecom, null);
});
test("N-11 form accepts sourced device coverage and a separate restricted-record existence flag", () => {
  const entry = {
    ...createEmptyElectricalSecurityCoverageEntry(),
    deviceId: "CAM-SYN-01",
    deviceType: "CCTV camera",
    area: "Entry",
    coverageDescription: "Doorway noted on synthetic plan",
    sourceReference: "Synthetic plan, sheet 1",
  };
  const candidate = {
    ...createEmptyElectricalForm(),
    securityCoverageEntries: [entry],
    restrictedCredentialRecordExistsElsewhere: true,
  };
  const parsed = electricalFormSchema.parse(candidate);
  assert.deepEqual(parsed.securityCoverageEntries, [entry]);
  assert.equal(parsed.restrictedCredentialRecordExistsElsewhere, true);
  const result = calculateElectricalForm(form({ securityCoverageEntries: [entry], restrictedCredentialRecordExistsElsewhere: true }));
  assert.equal(result.security?.status, "draft-unverified");
  assert.equal(result.security?.verifiedQuoteEligible, false);
  assert.equal(result.security?.entries[0].sourceReference, entry.sourceReference);
  assert.equal(result.security?.restrictedCredentialRecordExistsElsewhere, true);
  assert.equal(result.security?.consistent, true);
  const incomplete = calculateElectricalForm(form({ securityCoverageEntries: [{ ...entry, area: "" }] }));
  assert.equal(incomplete.security?.issues[0].kind, "incomplete-security-coverage");
  const duplicate = calculateElectricalForm(form({ securityCoverageEntries: [entry, { ...entry, sourceReference: "Synthetic plan, sheet 2" }] }));
  assert.equal(duplicate.security?.issues[0].kind, "duplicate-security-device-id");
  const legacy = { ...candidate } as Record<string, unknown>;
  delete legacy.securityCoverageEntries;
  delete legacy.restrictedCredentialRecordExistsElsewhere;
  assert.deepEqual(electricalFormSchema.parse(legacy).securityCoverageEntries, []);
  assert.equal(electricalFormSchema.parse(legacy).restrictedCredentialRecordExistsElsewhere, false);
  assert.equal(electricalFormSchema.safeParse({ ...candidate, password: "TEST-ONLY-DO-NOT-STORE" }).success, false);
});
test("a blank row is skipped, a half-filled row is an error naming the row and the field", () => {
  assert.equal(calculateElectricalForm(form({ voltageRuns: [createEmptyElectricalVoltageRun()] })).voltageDrop, null);
  assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ routeLengthM: op("") })] })), /Run 1 route length: enter the value\./);
});

test("blank load, board and way rows are skipped in every section, not reported", () => {
  const blank = form({ loads: [createEmptyElectricalLoad()], boards: [createEmptyElectricalBoard()], assignments: [createEmptyElectricalAssignment()] });
  assert.deepEqual(calculateElectricalForm(blank), { voltageDrop: null, loadSchedule: null, boardSchedule: null, controlsIo: null, telecom: null, instrumentationLoop: null, security: null, lighting: null, protection: null, earthing: null, testHandover: null, energySystem: null, containment: null, circuitBoardJoin: null, circuitIdentity: null, singleLineDiagram: null });
  // A row with anything in it is no longer blank, so it is validated.
  assert.throws(() => calculateElectricalForm(form({ loads: [{ ...createEmptyElectricalLoad(), circuitId: "C1" }] })), /Load 1 board: enter the identifier./);
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...createEmptyElectricalBoard(), boardId: "DB-1" }] })), /Board 1 total ways:/);
});

test("a value with no source reference is refused rather than calculated", () => {
  assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ cableMvPerAmpM: op("4", "") })] })), /cable mV\/A\.m: enter the source reference/);
});

test("the voltage drop worksheet reports the drop in volts and percent against the entered limit", () => {
  const result = calculateElectricalForm(form({ voltageRuns: [voltageRun()] }));
  assert.equal(result.voltageDrop!.runs[0].dropV, 4);
  assert.equal(result.voltageDrop!.runs[0].withinSuppliedLimit, true);
  assert.equal(result.voltageDrop!.status, "draft-unverified");
});

test("zero, negative, signed and non-decimal values are refused in plain words", () => {
  for (const bad of ["0", "-5", "+5", "1e3", "abc", "5,5"]) {
    assert.throws(() => calculateElectricalForm(form({ voltageRuns: [voltageRun({ loadCurrentA: op(bad) })] })), /Run 1 load current:/, `value "${bad}" should be refused`);
  }
});

test("a blank diversity factor leaves demand unknown, never zero; a reference with no value is refused", () => {
  const loads = [
    { ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: op("10"), diversityFactor: op("0.5") },
    { ...createEmptyElectricalLoad(), circuitId: "C2", boardId: "DB-1", connectedKw: op("4"), diversityFactor: op("", "") },
  ];
  const result = calculateElectricalForm(form({ loads }));
  assert.equal(result.loadSchedule!.boards[0].connectedKw, 14);
  assert.equal(result.loadSchedule!.boards[0].demandKw, null);
  assert.equal(result.loadSchedule!.demandKw, null);
  const halfFilled = [{ ...loads[0], diversityFactor: op("", "Designer basis") }];
  assert.throws(() => calculateElectricalForm(form({ loads: halfFilled })), /Load 1 diversity factor: enter the value for this reference/);
});

test("N-07 form phases reconcile circuit and way and retain sourced equipment on the way", () => {
  const load = { ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", phase: "L1" as const, connectedKw: op("7.1") };
  const assignment = { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1", phase: "L2" as const, deviceId: "CB-SYN-1", equipmentRatingA: op("37", "SYNTHETIC TEST TABLE - not a standard"), equipmentRevision: "SYNTH-REV-A" };
  const result = calculateElectricalForm(form({ loads: [load], boards: [jboard], assignments: [assignment] }));
  assert.deepEqual(result.circuitBoardJoin!.issues, [{ kind: "way-phase-mismatch", circuitId: "C1", boardId: "DB-1", wayNumber: 1, circuitPhase: "L1", wayPhase: "L2" }]);
  assert.equal(result.circuitBoardJoin!.phaseReconciled, false);
  assert.deepEqual(result.boardSchedule!.assignments[0].equipmentRatingA, { value: 37, sourceReference: "SYNTHETIC TEST TABLE - not a standard" });
  assert.equal(result.boardSchedule!.assignments[0].equipmentRevision, "SYNTH-REV-A");
});

test("a diversity factor above 1 is refused by the engine and reported as one plain sentence by the screen helper", () => {
  const loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: op("10"), diversityFactor: op("1.5") }];
  const evaluated = evaluateElectricalForm(form({ loads }));
  assert.equal(evaluated.result, null);
  assert.match(evaluated.error, /\S/);
  assert.ok(!evaluated.error.includes("{"), "no raw JSON in the message");
});

test("the board schedule reports spare ways and flags a way used twice; ways must be whole numbers", () => {
  const boards = [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: ref }];
  const assignments = [
    { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1" },
    { ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C2", wayNumber: "1" },
  ];
  const result = calculateElectricalForm(form({ boards, assignments }));
  assert.equal(result.boardSchedule!.boards[0].spareWays, 5);
  assert.deepEqual(result.boardSchedule!.issues.map((issue) => issue.kind), ["way-used-twice"]);
  for (const bad of ["1.5", "-1", "0", "x", ""]) {
    assert.throws(() => calculateElectricalForm(form({ boards, assignments: [{ ...assignments[0], wayNumber: bad }] })), /Way 1 number:/, `way "${bad}" should be refused`);
  }
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...boards[0], totalWays: "6.5" }] })), /Board 1 total ways:/);
});

test("listing circuit ways with no board is refused, and a board needs its source reference", () => {
  assert.throws(() => calculateElectricalForm(form({ assignments: [{ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1" }] })), /enter at least one board/);
  assert.throws(() => calculateElectricalForm(form({ boards: [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: "" }] })), /Board 1: enter the source reference/);
});

test("the stored form schema is strict: extra keys and numbers in place of text are refused", () => {
  assert.throws(() => electricalFormSchema.parse({ ...createEmptyElectricalForm(), extra: 1 }));
  assert.throws(() => electricalFormSchema.parse({ ...createEmptyElectricalForm(), voltageRuns: [{ ...voltageRun(), loadCurrentA: { value: 20, sourceReference: ref } }] }));
  assert.doesNotThrow(() => electricalFormSchema.parse(createEmptyElectricalForm()));
});

test("legacy electrical forms default optional protection revision records", () => {
  const legacy = { ...createEmptyElectricalForm() } as Record<string, unknown>;
  delete legacy.protectionCurveTable;
  delete legacy.protectionCurveLastUsed;
  delete legacy.protectionFaultAssumptionSet;
  delete legacy.protectionFaultAssumptionLastUsed;
  const parsed = electricalFormSchema.parse(legacy);
  assert.equal(parsed.protectionCurveTable, null);
  assert.equal(parsed.protectionCurveLastUsed, null);
  assert.equal(parsed.protectionFaultAssumptionSet, null);
  assert.equal(parsed.protectionFaultAssumptionLastUsed, null);
});

test("protection output names the supplied curve table revision and records when its values change", () => {
  const curveTable = {
    ...createEmptyElectricalProtectionCurveTable(),
    tableId: "SYNTHETIC-CURVES",
    revision: "REV-A",
    sourceReference: "SYNTHETIC TEST CURVE TABLE - not a standard",
    deviceCurves: [{ deviceId: "D1", points: [{
      faultCurrentKa: op("2", "SYNTHETIC curve point"),
      tripTimeMs: op("100", "SYNTHETIC curve point"),
    }] }],
  };
  const protectionCircuits = [{
    ...createEmptyElectricalProtectionCircuit(),
    circuitId: "C1",
    designCurrentA: op("16"),
    cableCapacityA: op("25"),
    prospectiveFaultKa: op("6"),
  }];
  const protectionDevices = [{
    ...createEmptyElectricalProtectionDevice(),
    deviceId: "D1",
    circuitId: "C1",
    ratingA: op("20"),
    breakingCapacityKa: op("10"),
  }];
  const result = calculateElectricalForm(form({ protectionCircuits, protectionDevices, protectionCurveTable: curveTable }));
  assert.deepEqual(result.protection?.curveTable, {
    tableId: "SYNTHETIC-CURVES",
    revision: "REV-A",
    sourceReference: "SYNTHETIC TEST CURVE TABLE - not a standard",
    deviceCount: 1,
    pointCount: 1,
  });
  const used = snapshotProtectionCurveTable(curveTable);
  assert.ok(used);
  assert.equal(protectionCurveTableIsStale(curveTable, used), false);
  assert.equal(protectionCurveTableIsStale({ ...curveTable, revision: "REV-B" }, used), true);
  assert.equal(protectionCurveTableIsStale({ ...curveTable, deviceCurves: [{ deviceId: "D1", points: [{
    faultCurrentKa: op("3", "SYNTHETIC curve point"), tripTimeMs: op("100", "SYNTHETIC curve point"),
  }] }] }, used), true);
  assert.equal(protectionCurveTableIsStale(null, used), true);
});

test("fault assumption revision and circuit fault inputs are named and snapshotted together", () => {
  const protectionCircuits = [{
    ...createEmptyElectricalProtectionCircuit(),
    circuitId: "C1",
    designCurrentA: op("16"),
    cableCapacityA: op("25"),
    prospectiveFaultKa: op("6", "SYNTHETIC supplied fault level"),
  }];
  const protectionDevices = [{
    ...createEmptyElectricalProtectionDevice(),
    deviceId: "D1",
    circuitId: "C1",
    ratingA: op("20"),
    breakingCapacityKa: op("10"),
  }];
  const result = calculateElectricalForm(form({ protectionCircuits, protectionDevices }));
  assert.deepEqual(result.protection?.faultAssumptionSet, {
    setId: "SYNTHETIC-FAULT-ASSUMPTIONS",
    revision: "REV-A",
    sourceReference: "SYNTHETIC TEST FAULT ASSUMPTIONS - not a design reference",
    circuitCount: 1,
  });
  assert.equal(result.protection?.consistent, true);
  const used = snapshotProtectionFaultAssumptionSet(faultAssumptionSet, protectionCircuits);
  assert.ok(used);
  assert.equal(used.setId, "SYNTHETIC-FAULT-ASSUMPTIONS");
  assert.equal(used.revision, "REV-A");
  assert.equal(protectionFaultAssumptionSetIsStale(faultAssumptionSet, protectionCircuits, used), false);
  assert.equal(protectionFaultAssumptionSetIsStale({ ...faultAssumptionSet, revision: "REV-B" }, protectionCircuits, used), true);
  assert.equal(protectionFaultAssumptionSetIsStale({ ...faultAssumptionSet, sourceReference: "changed source" }, protectionCircuits, used), true);
  assert.equal(protectionFaultAssumptionSetIsStale(faultAssumptionSet, [{ ...protectionCircuits[0], prospectiveFaultKa: op("6.1", "changed fault input") }], used), true);
  assert.equal(protectionFaultAssumptionSetIsStale(null, protectionCircuits, used), true);
});

test("a protection comparison without a revisioned fault assumption set does not pass as consistent", () => {
  const protectionCircuits = [{
    ...createEmptyElectricalProtectionCircuit(),
    circuitId: "C1",
    designCurrentA: op("16"),
    cableCapacityA: op("25"),
    prospectiveFaultKa: op("6"),
  }];
  const protectionDevices = [{
    ...createEmptyElectricalProtectionDevice(),
    deviceId: "D1",
    circuitId: "C1",
    ratingA: op("20"),
    breakingCapacityKa: op("10"),
  }];
  const result = calculateElectricalForm(form({ protectionCircuits, protectionDevices, protectionFaultAssumptionSet: null }));
  assert.equal(result.protection?.faultAssumptionSet, null);
  assert.equal(result.protection?.consistent, false);
  assert.deepEqual(result.protection?.issues, [{ kind: "fault-assumption-set-not-recorded" }]);
});

test("the screen helper never throws and returns the same result as the calculation", () => {
  const good = evaluateElectricalForm(form({ voltageRuns: [voltageRun()] }));
  assert.equal(good.error, "");
  assert.equal(good.result!.voltageDrop!.runs[0].dropV, 4);
  const bad = evaluateElectricalForm(form({ voltageRuns: [voltageRun({ circuitId: "" })] }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /Run 1 circuit: enter the identifier\./);
});

test("calculating does not change the form it is given", () => {
  const given = form({ voltageRuns: [voltageRun()] });
  const snapshot = JSON.stringify(given);
  calculateElectricalForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});

const fixtureType = (over = {}) => ({ ...createEmptyElectricalFixtureType(), fixtureTypeId: "LED-A", luminousFluxLm: op("4000", "Synthetic fixture data sheet"), ...over });
const room = (over = {}) => ({
  ...createEmptyElectricalRoom(), roomId: "R1", areaM2: op("20", "Synthetic room schedule"), targetLux: op("300", "Synthetic design brief"),
  fixtureTypeId: "LED-A", fixtureCount: "4", utilisationFactor: op("0.6", "Synthetic design basis"), maintenanceFactor: op("0.8", "Synthetic design basis"), ...over,
});

test("the lighting section reports the average against the target, with the target carried in the result", () => {
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room()] }));
  assert.equal(result.lighting!.rooms[0].averageLux, 384);
  assert.equal(result.lighting!.rooms[0].targetLux, 300);
  assert.equal(result.lighting!.rooms[0].meetsTarget, true);
  assert.equal(result.lighting!.status, "draft-unverified");
});

test("the lighting result names the supplied fixture table and keeps the synthetic source label", () => {
  const fixtureTable = { ...createEmptyElectricalLightingFixtureTable(), tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture reference case - not approved photometry" };
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], fixtureTable, rooms: [room()] }));
  assert.deepEqual(result.lighting!.fixtureTable, { tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture reference case - not approved photometry", fixtureTypeCount: 1 });
  assert.equal(result.lighting!.rooms[0].averageLux, 384);
});

test("the lighting form carries a sourced measured-average reference and compares it with the supplied tolerance", () => {
  const result = calculateElectricalForm(form({
    fixtureTypes: [fixtureType()],
    fixtureTable: { ...createEmptyElectricalLightingFixtureTable(), tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic reference fixture table" },
    rooms: [room({ measuredAverageLux: op("390", "Synthetic reference measurement"), referenceToleranceLux: op("5", "Synthetic comparison tolerance") })],
  }));
  assert.deepEqual(result.lighting!.rooms[0].referenceComparison, {
    measuredAverageLux: 390,
    measuredSourceReference: "Synthetic reference measurement",
    toleranceLux: 5,
    toleranceSourceReference: "Synthetic comparison tolerance",
    differenceLux: -6,
    withinTolerance: false,
  });
  assert.equal(result.lighting!.issues[0].kind, "reference-average-lux-outside-tolerance");
});

test("the lighting form accepts a sourced zero tolerance but requires both whole-lux references", () => {
  const exact = calculateElectricalForm(form({
    fixtureTypes: [fixtureType()],
    rooms: [room({ measuredAverageLux: op("384", "Synthetic measured average"), referenceToleranceLux: op("0", "Synthetic tolerance") })],
  }));
  assert.equal(exact.lighting!.rooms[0].referenceComparison?.withinTolerance, true);
  assert.throws(() => calculateElectricalForm(form({
    fixtureTypes: [fixtureType()],
    rooms: [room({ measuredAverageLux: op("384", "Synthetic measured average") })],
  })), /Room 1: enter both the measured average and its reference tolerance, or leave both blank/);
  assert.throws(() => calculateElectricalForm(form({
    fixtureTypes: [fixtureType()],
    rooms: [room({ measuredAverageLux: op("384.5", "Synthetic measured average"), referenceToleranceLux: op("1", "Synthetic tolerance") })],
  })), /Room 1 measured average \(lux\): enter a whole number of lux/);
});

test("a supplied fixture table requires its identity, revision and source", () => {
  const fixtureTable = createEmptyElectricalLightingFixtureTable();
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()], fixtureTable, rooms: [room()] })), /Lighting fixture table id: enter the identifier\./);
});

test("a blank factor leaves the lighting average unknown, never assumed to be 1; a reference with no value is refused", () => {
  const blank = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ utilisationFactor: op("", "") })] }));
  assert.equal(blank.lighting!.rooms[0].averageLux, null);
  assert.equal(blank.lighting!.rooms[0].meetsTarget, null);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ maintenanceFactor: op("", "Designer basis") })] })), /Room 1 maintenance factor: enter the value for this reference/);
});

test("zero fixtures is a real answer (0 lux, below target), not an error and not blank", () => {
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room({ fixtureCount: "0" })] }));
  assert.equal(result.lighting!.rooms[0].averageLux, 0);
  assert.equal(result.lighting!.rooms[0].meetsTarget, false);
});

test("lighting inputs that are wrong are refused in plain words naming the room and the field", () => {
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ areaM2: op("20.005", "Synthetic") }, /Room 1 area \(m2\): enter at most 2 decimal places\./],
    [{ areaM2: op("0", "Synthetic") }, /Room 1 area \(m2\): enter a value greater than zero\./],
    [{ targetLux: op("300.5", "Synthetic") }, /Room 1 target \(lux\): enter a whole number, no decimals\./],
    [{ utilisationFactor: op("1.2", "Synthetic") }, /Room 1 utilisation factor: enter a value between 0 and 1./],
    [{ maintenanceFactor: op("0.8005", "Synthetic") }, /Room 1 maintenance factor: enter at most 3 decimal places./],
    [{ fixtureCount: "" }, /Room 1 number of fixtures: enter a whole number, 0 or more./],
    [{ fixtureCount: "1.5" }, /Room 1 number of fixtures: enter a whole number, no decimals or signs./],
    [{ fixtureCount: "-1" }, /Room 1 number of fixtures: enter a whole number, no decimals or signs./],
    [{ areaM2: op("20", "") }, /Room 1 area \(m2\): enter the source reference/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [room(over)] })), message);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType({ luminousFluxLm: op("4000.5", "Synthetic") })], rooms: [room()] })), /Fixture type 1 light output \(lumens\): enter a whole number, no decimals\./);
});

test("rooms need fixture types and fixture types need rooms; blank lighting rows are skipped", () => {
  assert.throws(() => calculateElectricalForm(form({ rooms: [room()] })), /Lighting: enter at least one fixture type before listing rooms./);
  assert.throws(() => calculateElectricalForm(form({ fixtureTypes: [fixtureType()] })), /Lighting: enter at least one room./);
  const blank = calculateElectricalForm(form({ fixtureTypes: [createEmptyElectricalFixtureType()], rooms: [createEmptyElectricalRoom()] }));
  assert.equal(blank.lighting, null);
});

test("a draft saved before the lighting sections existed still opens, with those sections empty", () => {
  const { fixtureTypes, fixtureTable, rooms, ...old } = createEmptyElectricalForm();
  void fixtureTypes; void fixtureTable; void rooms;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual(parsed.fixtureTypes, []);
  assert.equal(parsed.fixtureTable, null);
  assert.deepEqual(parsed.rooms, []);
  assert.deepEqual(calculateElectricalForm(old), { voltageDrop: null, loadSchedule: null, boardSchedule: null, controlsIo: null, telecom: null, instrumentationLoop: null, security: null, lighting: null, protection: null, earthing: null, testHandover: null, energySystem: null, containment: null, circuitBoardJoin: null, circuitIdentity: null, singleLineDiagram: null });
});

test("an older saved lighting room opens with the optional reference comparison blank", () => {
  const oldRoom = room() as unknown as Record<string, unknown>;
  delete oldRoom.measuredAverageLux;
  delete oldRoom.referenceToleranceLux;
  const result = calculateElectricalForm(form({ fixtureTypes: [fixtureType()], rooms: [oldRoom as unknown as ElectricalForm["rooms"][number]] }));
  assert.equal(result.lighting!.rooms[0].averageLux, 384);
  assert.equal(result.lighting!.rooms[0].referenceComparison, null);
});

const protCircuit = (over = {}) => ({
  ...createEmptyElectricalProtectionCircuit(), circuitId: "C1", designCurrentA: op("16", "Synthetic load schedule"),
  cableCapacityA: op("25", "Synthetic cable table"), prospectiveFaultKa: op("6", "Synthetic fault study"), ...over,
});
const protDevice = (over = {}) => ({
  ...createEmptyElectricalProtectionDevice(), deviceId: "D1", circuitId: "C1", upstreamDeviceId: "",
  ratingA: op("20", "Synthetic data sheet"), breakingCapacityKa: op("10", "Synthetic data sheet"), ...over,
});

test("the protection section is consistent when the figures sit inside the limits entered, and says what it is not", () => {
  const result = calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice()] }));
  assert.equal(result.protection!.consistent, true);
  assert.equal(result.protection!.status, "draft-unverified");
  assert.ok(result.protection!.exclusions.includes("time-current curves"));
});

test("protection figures that disagree are reported by the engine, and a blank upstream means no upstream device", () => {
  const low = calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice({ ratingA: op("10", "Synthetic") })] }));
  assert.deepEqual(low.protection!.issues.map((issue) => issue.kind), ["rating-below-design-current"]);
  const weak = calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice({ breakingCapacityKa: op("4.5", "Synthetic") })] }));
  assert.deepEqual(weak.protection!.issues.map((issue) => issue.kind), ["breaking-capacity-below-fault-level"]);
  const unknownUpstream = calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice({ upstreamDeviceId: "X9" })] }));
  assert.deepEqual(unknownUpstream.protection!.issues.map((issue) => issue.kind), ["unknown-upstream-device"]);
  const noUpstream = calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice({ upstreamDeviceId: "   " })] }));
  assert.deepEqual(noUpstream.protection!.issues, []);
});

test("a half-filled protection row is refused in plain words; circuits need devices and devices need circuits", () => {
  assert.throws(() => calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [{ ...createEmptyElectricalProtectionDevice(), deviceId: "D1" }] })), /Protection device 1 circuit: enter the identifier/);
  assert.throws(() => calculateElectricalForm(form({ protectionCircuits: [protCircuit({ cableCapacityA: op("", "") })], protectionDevices: [protDevice()] })), /Protection circuit 1 cable capacity: enter the value/);
  assert.throws(() => calculateElectricalForm(form({ protectionDevices: [protDevice()] })), /Protection: enter at least one circuit before listing devices/);
  assert.throws(() => calculateElectricalForm(form({ protectionCircuits: [protCircuit()] })), /Protection: enter at least one device/);
  assert.throws(() => calculateElectricalForm(form({ protectionCircuits: [protCircuit()], protectionDevices: [protDevice({ ratingA: op("20", "") })] })), /Protection device 1 rating: enter the source reference/);
});

test("blank protection rows are skipped, and a draft saved before the protection arrays existed still opens", () => {
  const blank = calculateElectricalForm(form({ protectionCircuits: [createEmptyElectricalProtectionCircuit()], protectionDevices: [createEmptyElectricalProtectionDevice()] }));
  assert.equal(blank.protection, null);
  const { protectionCircuits, protectionDevices, ...old } = createEmptyElectricalForm();
  void protectionCircuits; void protectionDevices;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual(parsed.protectionCircuits, []);
  assert.deepEqual(parsed.protectionDevices, []);
});

const earthCircuit = (over = {}) => ({
  ...createEmptyElectricalEarthingCircuit(), circuitId: "C1", conductorId: "CPC-1", criteriaDocumentId: "SYNTH-DESIGN-1", requiredMinimumMm2: op("2.5", "Synthetic design basis"),
  protectiveConductorMm2: op("2.5", "Synthetic cable schedule"), ...over,
});
const electrode = (over = {}) => ({ ...createEmptyElectricalElectrode(), electrodeId: "E1", criteriaDocumentId: "SYNTH-DESIGN-1", resistanceOhm: op("8", "Synthetic test"), limitOhm: op("10", "Synthetic design basis"), ...over });
const bond = (name: string) => ({ ...createEmptyElectricalBond(), name });

test("the earthing section compares conductor size, electrode resistance and the bond lists with what was entered", () => {
  const ok = calculateElectricalForm(form({ earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()], earthingCircuits: [earthCircuit()], electrodes: [electrode()], requiredBonds: [bond("water")], recordedBonds: [bond("water")] }));
  assert.equal(ok.earthing!.consistent, true);
  assert.equal(ok.earthing!.status, "draft-unverified");
  const bad = calculateElectricalForm(form({
    earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()],
    earthingCircuits: [earthCircuit({ protectiveConductorMm2: op("1.5", "Synthetic") })],
    electrodes: [electrode({ resistanceOhm: op("12", "Synthetic") })],
    requiredBonds: [bond("water"), bond("gas")], recordedBonds: [bond("water"), bond("Gas")],
  }));
  assert.deepEqual(bad.earthing!.issues.map((issue) => issue.kind), ["protective-conductor-below-minimum", "electrode-resistance-above-limit", "required-bond-not-recorded", "recorded-bond-not-required"]);
});

test("the electrical form returns a sourced test point linked to a named conductor", () => {
  const testPoint = {
    testPointId: "TP-1",
    location: "Synthetic main earth bar",
    conductorId: "CPC-1",
    criteriaDocumentId: "SYNTH-DESIGN-1",
    expectedValue: op("0.4", "Synthetic design criterion, revision A"),
    unit: "ohm",
  };
  const result = calculateElectricalForm(form({
    earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()],
    earthingCircuits: [earthCircuit({ conductorId: "CPC-1" })],
    earthingTestPoints: [testPoint],
  }));
  assert.deepEqual(result.earthing!.testPoints, [{
    ...testPoint,
    expectedValue: { value: 0.4, sourceReference: "Synthetic design criterion, revision A" },
  }]);
  assert.equal(result.earthing!.testPointCount, 1);
  assert.deepEqual(result.earthing!.issues, []);
});

test("the electrical form carries reviewed-design document links for conductor, electrode and test-point criteria", () => {
  const result = calculateElectricalForm(form({
    earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()],
    earthingCircuits: [earthCircuit()],
    electrodes: [electrode()],
    earthingTestPoints: [{
      testPointId: "TP-1",
      location: "Synthetic earth bar",
      conductorId: "CPC-1",
      criteriaDocumentId: "SYNTH-DESIGN-1",
      expectedValue: op("0.4", "Synthetic criteria document, page 2"),
      unit: "ohm",
    }],
  }));
  assert.equal(result.earthing!.consistent, true);
  assert.equal(result.earthing!.criteriaDocuments[0].documentId, "SYNTH-DESIGN-1");
  assert.deepEqual(result.earthing!.criteriaLinks.map(link => [link.targetKind, link.targetId, link.documentId, link.revision]), [
    ["conductor", "C1", "SYNTH-DESIGN-1", "A"],
    ["electrode", "E1", "SYNTH-DESIGN-1", "A"],
    ["test point", "TP-1", "SYNTH-DESIGN-1", "A"],
  ]);
});

test("the electrical form reports a criteria document that has not been marked reviewed", () => {
  const result = calculateElectricalForm(form({
    earthingCriteriaDocuments: [{ ...syntheticEarthingCriteriaDocument(), reviewStatus: "not-reviewed" }],
    earthingCircuits: [earthCircuit()],
    electrodes: [],
  }));
  assert.deepEqual(result.earthing!.issues, [{
    kind: "criteria-document-not-user-reported-reviewed",
    targetKind: "conductor",
    targetId: "C1",
    documentId: "SYNTH-DESIGN-1",
  }]);
});

test("a blank conductor size means none recorded, reported and never taken as adequate", () => {
  const result = calculateElectricalForm(form({ earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()], earthingCircuits: [earthCircuit({ protectiveConductorMm2: op("", "") })] }));
  assert.deepEqual(result.earthing!.issues, [{ kind: "no-protective-conductor-recorded", circuitId: "C1" }]);
  assert.throws(() => calculateElectricalForm(form({ earthingCriteriaDocuments: [syntheticEarthingCriteriaDocument()], earthingCircuits: [earthCircuit({ protectiveConductorMm2: op("", "Cable schedule") })] })), /Earthing circuit 1 protective conductor: enter the value for this reference/);
});

test("half-filled earthing rows are refused in plain words, and blank rows and bond names are skipped", () => {
  assert.throws(() => calculateElectricalForm(form({ earthingCircuits: [earthCircuit({ requiredMinimumMm2: op("", "") })] })), /Earthing circuit 1 required minimum: enter the value/);
  assert.throws(() => calculateElectricalForm(form({ electrodes: [electrode({ limitOhm: op("10", "") })] })), /Electrode 1 limit: enter the source reference/);
  assert.throws(() => calculateElectricalForm(form({ electrodes: [electrode({ electrodeId: "" })] })), /Electrode 1 id: enter the identifier/);
  const blank = calculateElectricalForm(form({ earthingCircuits: [createEmptyElectricalEarthingCircuit()], electrodes: [createEmptyElectricalElectrode()], requiredBonds: [bond("  ")], recordedBonds: [bond("")] }));
  assert.equal(blank.earthing, null);
});

test("bond lists alone are enough to run the earthing section, and a draft from before the earthing arrays still opens", () => {
  const listsOnly = calculateElectricalForm(form({ requiredBonds: [bond("steel frame")] }));
  assert.deepEqual(listsOnly.earthing!.issues, [{ kind: "required-bond-not-recorded", item: "steel frame" }]);
  const { earthingCircuits, electrodes, requiredBonds, recordedBonds, earthingTestPoints, ...old } = createEmptyElectricalForm();
  void earthingCircuits; void electrodes; void requiredBonds; void recordedBonds; void earthingTestPoints;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual([parsed.earthingCircuits, parsed.electrodes, parsed.requiredBonds, parsed.recordedBonds, parsed.earthingTestPoints], [[], [], [], [], []]);
});

test("earthing circuit records from before conductor ids and test points still open", () => {
  const { earthingTestPoints, ...oldForm } = createEmptyElectricalForm();
  void earthingTestPoints;
  const { conductorId, ...oldCircuit } = createEmptyElectricalEarthingCircuit();
  void conductorId;
  const parsed = electricalFormSchema.parse({
    ...oldForm,
    earthingCircuits: [{ ...oldCircuit, circuitId: "C1", requiredMinimumMm2: op("2.5", "Synthetic legacy basis") }],
  });
  assert.equal(parsed.earthingCircuits[0].conductorId, "");
  assert.deepEqual(parsed.earthingTestPoints, []);
});

const croute = (over = {}) => ({ ...createEmptyElectricalContainmentRoute(), routeId: "R1", circuitIds: "C1, C2", allowanceM: op("2", "Synthetic allowance note"), ...over });
const csegment = (over = {}) => ({ ...createEmptyElectricalContainmentSegment(), routeId: "R1", segmentId: "S1", lengthM: op("12.4", "Synthetic route drawing"), ...over });

test("containment totals segments plus the supplied allowance and gives each circuit a cable length rounded up", () => {
  const result = calculateElectricalForm(form({ containmentRoutes: [croute(), croute({ routeId: "R2", circuitIds: "C1", allowanceM: op("", "") })], containmentSegments: [csegment(), csegment({ segmentId: "S2", lengthM: op("3.1", "Synthetic") }), csegment({ routeId: "R2", segmentId: "S1", lengthM: op("5", "Synthetic") })] }));
  const containment = result.containment!;
  assert.equal(containment.routes[0].lengthM, 17.5);
  assert.equal(containment.routes[1].allowanceM, 0);
  const c1 = containment.circuits.find((circuit) => circuit.circuitId === "C1")!;
  assert.equal(c1.routeLengthM, 22.5);
  assert.equal(c1.orderLengthM, 23);
  assert.equal(containment.circuits.find((circuit) => circuit.circuitId === "C2")!.orderLengthM, 18);
});

test("a segment length of 1.005 is read exactly and rounds up", () => {
  const result = calculateElectricalForm(form({ containmentRoutes: [croute({ circuitIds: "C1", allowanceM: op("", "") })], containmentSegments: [csegment({ lengthM: op("1.005", "Synthetic") })] }));
  assert.equal(result.containment!.circuits[0].orderLengthM, 2);
});

test("electrical form derives a plan-linked route from live geometry and reports supplied fill and clearance checks", () => {
  const binding = { entityId: "RUN-1", revision: 3, sheet: 0, documentId: "DOC-1", sourceSha256: "a".repeat(64), calibrationId: "cal:0:manual:1:CAL-1", calibrationFingerprint: "b".repeat(64), points: [{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 4 }] };
  const planRoutes = { sheet: 0, unavailableReason: null, routes: [{ ...binding, label: "Feeder route", sourceName: "Synthetic plan", available: true, unavailableReason: null, segmentLengthsM: [5, 3] }] };
  const route = { ...createEmptyElectricalContainmentRoute(), routeId: "R-PLAN", circuitIds: "C1", planBinding: binding,
    usableAreaMm2: op("100", "Synthetic tray schedule row 4"), maximumFillPercent: op("20", "Synthetic project note 6"),
    clearances: [{ clearanceId: "CL1", label: "Lighting tray", measuredMm: op("12", "Synthetic plan dimension A"), requiredMm: op("15", "Synthetic project note B") }],
  };
  const input = form({ voltageRuns: [voltageRun()], containmentRoutes: [route], containmentCableTable: {
    tableId: "T-1", revision: "rev C", sourceReference: "Synthetic cable table page 8", cables: [{ cableId: "TYPE-A", circuitId: "C1", count: "2", diameterMm: op("4", "Synthetic cable table row 2") }],
  } });
  const result = calculateElectricalForm(input, planRoutes).containment!;
  assert.deepEqual(result.routes[0].segmentLengthsM, [5, 3]);
  assert.equal(result.routes[0].lengthM, 8);
  assert.ok(Math.abs(result.routes[0].fill!.fillPercent - (2 * Math.PI * 4)) < 1e-10);
  assert.equal(result.routes[0].fill!.withinMaximum, false);
  assert.equal(result.routes[0].clearanceFindings[0].status, "below-required");

  const changed = { ...planRoutes, routes: [{ ...planRoutes.routes[0], revision: 4, segmentLengthsM: [50, 30] }] };
  assert.match(evaluateElectricalForm(input, changed).error, /no longer matches current plan geometry/i);
});

test("containment references without their measured values are refused", () => {
  const binding = { entityId: "RUN-1", revision: 3, sheet: 0, documentId: "DOC-1", sourceSha256: "a".repeat(64), calibrationId: "cal:0:manual:1:CAL-1", calibrationFingerprint: "b".repeat(64), points: [{ x: 0, y: 0 }, { x: 3, y: 4 }] };
  const route = { ...createEmptyElectricalContainmentRoute(), routeId: "R-PLAN", circuitIds: "C1", planBinding: binding,
    clearances: [{ clearanceId: "CL1", label: "Tray", measuredMm: op("", "A reference with no value"), requiredMm: op("15", "Synthetic note") }],
  };
  const planRoutes = { sheet: 0, unavailableReason: null, routes: [{ ...binding, label: "Feeder", sourceName: "Synthetic plan", available: true, unavailableReason: null, segmentLengthsM: [5] }] };
  const input = form({ voltageRuns: [voltageRun()], containmentRoutes: [route], containmentCableTable: {
    tableId: "T-1", revision: "A", sourceReference: "Synthetic cable schedule", cables: [{ cableId: "TYPE-A", circuitId: "C1", count: "1", diameterMm: op("4") }],
  } });
  assert.match(evaluateElectricalForm(input, planRoutes).error, /enter the value for this reference, or clear the reference/i);
});

test("bad containment values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ElectricalForm>, RegExp]> = [
    [{ containmentRoutes: [], containmentSegments: [csegment()] }, /Containment: enter at least one route before listing segments/],
    [{ containmentRoutes: [croute({ routeId: " " })], containmentSegments: [csegment()] }, /Route 1 id: enter the identifier/],
    [{ containmentRoutes: [croute(), croute()], containmentSegments: [csegment()] }, /Route 2: R1 is listed more than once/],
    [{ containmentRoutes: [croute({ circuitIds: "" })], containmentSegments: [csegment()] }, /Route 1 circuits: enter at least one circuit/],
    [{ containmentRoutes: [croute({ circuitIds: "C1, C1" })], containmentSegments: [csegment()] }, /Route 1 circuits: C1 is listed more than once/],
    [{ containmentRoutes: [croute()], containmentSegments: [] }, /Route 1: add at least one segment for R1/],
    [{ containmentRoutes: [croute()], containmentSegments: [csegment({ routeId: "R9" })] }, /Segment 1 route: R9 is not in the list of routes/],
    [{ containmentRoutes: [croute()], containmentSegments: [csegment(), csegment()] }, /Route 1: segment S1 is listed more than once/],
    [{ containmentRoutes: [croute()], containmentSegments: [csegment({ lengthM: op("0", "Synthetic") })] }, /Segment 1 length: enter a value greater than zero/],
    [{ containmentRoutes: [croute()], containmentSegments: [csegment({ lengthM: op("5", "") })] }, /Segment 1 length: enter the source reference/],
    [{ containmentRoutes: [croute({ allowanceM: op("2", "") })], containmentSegments: [csegment()] }, /Route 1 allowance: enter the source reference/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateElectricalForm(form(over)), message);
});

test("blank containment rows are skipped and an older saved draft without them still opens", () => {
  assert.equal(calculateElectricalForm(form({ containmentRoutes: [createEmptyElectricalContainmentRoute()], containmentSegments: [createEmptyElectricalContainmentSegment()] })).containment, null);
  const { containmentRoutes, containmentSegments, ...old } = createEmptyElectricalForm();
  void containmentRoutes; void containmentSegments;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual([parsed.containmentRoutes, parsed.containmentSegments], [[], []]);
});

const jload = (circuitId: string, boardId: string) => ({ ...createEmptyElectricalLoad(), circuitId, boardId, connectedKw: op("2", "Synthetic load schedule") });
const jboard = { ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "6", sourceReference: "Synthetic board schedule" };
const jway = (boardId: string, circuitId: string, wayNumber: string) => ({ ...createEmptyElectricalAssignment(), boardId, circuitId, wayNumber });

test("the load schedule and the board ways are compared with no extra input", () => {
  const agree = calculateElectricalForm(form({ loads: [jload("C1", "DB-1"), jload("C2", "DB-1")], boards: [jboard], assignments: [jway("DB-1", "C1", "1"), jway("DB-1", "C2", "2")] }));
  assert.equal(agree.circuitBoardJoin!.consistent, true);
  const apart = calculateElectricalForm(form({ loads: [jload("C1", "DB-1"), jload("C2", "DB-1")], boards: [jboard], assignments: [jway("DB-1", "C1", "1"), jway("DB-9", "C2", "2"), jway("DB-1", "C7", "3")] }));
  assert.deepEqual(apart.circuitBoardJoin!.issues.map((issue) => issue.kind), ["assigned-to-other-board", "assigned-circuit-not-in-registry"]);
});

test("N-02 form calculates stated-phase connected totals against the sourced threshold and way schedule", () => {
  const loads = [
    { ...jload("C1", "DB-1"), phase: "L1" as const, connectedKw: op("9") },
    { ...jload("C2", "DB-1"), phase: "L2" as const, connectedKw: op("3") },
    { ...jload("C3", "DB-1"), phase: "L3" as const, connectedKw: op("6") },
  ];
  const board = { ...jboard, phaseBalanceThreshold: op("20", "Synthetic balance schedule, revision A") };
  const assignments = [
    { ...jway("DB-1", "C1", "1"), phase: "L1" as const },
    { ...jway("DB-1", "C2", "2"), phase: "L2" as const },
    { ...jway("DB-1", "C3", "3"), phase: "L3" as const },
  ];
  const result = calculateElectricalForm(form({ loads, boards: [board], assignments }));
  assert.deepEqual(result.loadSchedule!.boards[0].phaseConnectedKw, { L1: 9, L2: 3, L3: 6 });
  assert.equal(result.loadSchedule!.boards[0].phaseBalance.largestImbalancePercent, (9 - 3) / 9 * 100);
  assert.equal(result.loadSchedule!.boards[0].phaseBalance.withinThreshold, false);
  assert.deepEqual(result.loadSchedule!.issues.at(-1), {
    kind: "phase-imbalance-exceeds-threshold", boardId: "DB-1", heaviestPhase: "L1", lightestPhase: "L2",
    imbalancePercent: (9 - 3) / 9 * 100, thresholdPercent: 20,
    thresholdSourceReference: "Synthetic balance schedule, revision A", wayReferences: [{ circuitId: "C1", wayNumber: 1 }],
  });
});

test("N-02 threshold accepts zero with a source and refuses a value without a source", () => {
  const loads = [
    { ...jload("C1", "DB-1"), phase: "L1" as const },
    { ...jload("C2", "DB-1"), phase: "L2" as const },
    { ...jload("C3", "DB-1"), phase: "L3" as const },
  ];
  const balanced = calculateElectricalForm(form({ loads, boards: [{ ...jboard, phaseBalanceThreshold: op("0", "Synthetic balance schedule, revision A") }] }));
  assert.equal(balanced.loadSchedule!.boards[0].phaseBalance.thresholdPercent, 0);
  assert.throws(() => calculateElectricalForm(form({ loads, boards: [{ ...jboard, phaseBalanceThreshold: op("20", "") }] })), /phase-balance threshold: enter the source reference/);
  assert.throws(() => calculateElectricalForm(form({ loads, boards: [{ ...jboard, phaseBalanceThreshold: op("", "Synthetic balance schedule, revision A") }] })), /phase-balance threshold: enter the value for this reference/);
  assert.throws(() => calculateElectricalForm(form({ loads, boards: [{ ...jboard, phaseBalanceThreshold: op("101", "Synthetic balance schedule, revision A") }] })), /phase-balance threshold: enter a percentage from 0 to 100/);
});

test("N-02 accepts a sourced zero circuit factor and keeps an absent factor unknown", () => {
  const zero = calculateElectricalForm(form({
    loads: [{ ...jload("C1", "DB-1"), diversityFactor: op("0", "Synthetic demand schedule, revision A") }],
  }));
  assert.equal(zero.loadSchedule!.connectedKw, 2);
  assert.equal(zero.loadSchedule!.demandKw, 0);

  const missing = calculateElectricalForm(form({ loads: [jload("C1", "DB-1")] }));
  assert.equal(missing.loadSchedule!.connectedKw, 2);
  assert.equal(missing.loadSchedule!.demandKw, null);

  assert.throws(() => calculateElectricalForm(form({
    loads: [{ ...jload("C1", "DB-1"), diversityFactor: op("0", "") }],
  })), /Load 1 diversity factor: enter the source reference/);
});

test("N-02 accepts a sourced zero child-board feed factor", () => {
  const result = calculateElectricalForm(form({
    loads: [{ ...jload("C1", "SB-2"), diversityFactor: op("1", "Synthetic circuit demand, revision A") }],
    boards: [
      { ...jboard, boardId: "MB-1", feedType: "supply", feedFromBoardId: "" },
      { ...jboard, boardId: "SB-2", feedType: "board", feedFromBoardId: "MB-1", feedDiversityFactor: op("0", "Synthetic feeder schedule, revision A") },
    ],
  }));
  const main = result.loadSchedule!.boards.find((board) => board.boardId === "MB-1")!;
  const sub = result.loadSchedule!.boards.find((board) => board.boardId === "SB-2")!;
  assert.equal(sub.demandKw, 2);
  assert.equal(main.connectedKw, 2);
  assert.equal(main.demandKw, 0);
  assert.equal(result.loadSchedule!.demandKw, 0);
});

test("the join runs only when there are both loads and ways", () => {
  assert.equal(calculateElectricalForm(form({ loads: [jload("C1", "DB-1")] })).circuitBoardJoin, null);
  assert.equal(calculateElectricalForm(form({ boards: [jboard], assignments: [jway("DB-1", "C1", "1")] })).circuitBoardJoin, null);
});

const icircuit = (circuitId: string, boardId = "DB-1", over = {}) => ({ ...createEmptyElectricalIdentityCircuit(), circuitId, boardId, description: "Synthetic circuit", sourceReference: "Synthetic circuit list", ...over });
const idoc = (documentId: string, kind: "drawing" | "schedule" = "drawing", over = {}) => ({ ...createEmptyElectricalIdentityDocument(), kind, documentId, revision: "A", ...over });
const iref = (documentId: string, circuitId: string, boardId = "DB-1") => ({ ...createEmptyElectricalIdentityReference(), documentId, circuitId, boardId });
const iform = (over: Partial<ElectricalForm> = {}) => form({ identityCircuits: [icircuit("C1"), icircuit("C2")], identityDocuments: [idoc("E-01"), idoc("S-01", "schedule")], identityReferences: [iref("E-01", "C1"), iref("E-01", "C2"), iref("S-01", "C1"), iref("S-01", "C2")], ...over });

test("circuit identity agrees when every drawing and schedule names the same circuits on the same boards", () => {
  const result = calculateElectricalForm(iform());
  assert.equal(result.circuitIdentity!.circuitCount, 2);
  assert.equal(result.circuitIdentity!.consistent, true);
});

test("N-01 form uses sourced aliases to compare mentions while keeping the supplied ids", () => {
  const aliases = [{ documentId: "E-01", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic drawing key note 4" }];
  const input = iform({
    ...({ identityAliases: aliases } as unknown as Partial<ElectricalForm>),
    identityReferences: [iref("E-01", "OLD-C1"), iref("E-01", "C2"), iref("S-01", "C1"), iref("S-01", "C2")],
  });
  const referencesBefore = structuredClone(input.identityReferences);

  const result = calculateElectricalForm(input);

  assert.equal(result.circuitIdentity!.consistent, true);
  assert.deepEqual(result.circuitIdentity!.aliasMappings, aliases);
  assert.deepEqual(input.identityReferences, referencesBefore);
});

test("N-01 circuit rename updates an alias target and refuses to reuse an alias as a circuit id", () => {
  const aliases = [{ documentId: "E-01", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic drawing key note 4" }];
  const current = form({
    ...({ identityAliases: aliases } as unknown as Partial<ElectricalForm>),
    identityCircuits: [icircuit("C1")],
    calculated: true,
  });

  assert.match(electricalCircuitRenameError(current, 0, "C1", "OLD-C1") ?? "", /alias/i);
  const renamed = renameElectricalCircuit(current, 0, "C1", "C9") as unknown as { identityAliases: typeof aliases; calculated: boolean };
  assert.deepEqual(renamed.identityAliases, [{ documentId: "E-01", aliasId: "OLD-C1", circuitId: "C9", sourceReference: "Synthetic drawing key note 4" }]);
  assert.equal(renamed.calculated, false);
});

test("circuit identity reports a mismatch, an unknown circuit, a repeat and a circuit on no drawing or schedule", () => {
  const result = calculateElectricalForm(iform({ identityReferences: [iref("E-01", "C1", "DB-2"), iref("E-01", "C9"), iref("E-01", "C1", "DB-2"), iref("S-01", "c1")] }));
  const kinds: string[] = result.circuitIdentity!.issues.map((issue) => issue.kind);
  for (const kind of ["board-mismatch", "unknown-circuit", "duplicate-reference", "not-on-any-drawing", "not-on-any-schedule"]) assert.ok(kinds.includes(kind), kind);
  const caseSensitive = result.circuitIdentity!.issues.filter((issue) => issue.kind === "unknown-circuit");
  assert.equal(caseSensitive.length, 2);
});

test("bad identity values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ElectricalForm>, RegExp]> = [
    [{ identityCircuits: [] }, /Circuit identity: enter at least one circuit before listing/],
    [{ identityCircuits: [icircuit("C1", "DB-1", { sourceReference: "" })] }, /Circuit 1: enter the source reference/],
    [{ identityCircuits: [icircuit("C1", "")] }, /Circuit 1 board: enter the identifier/],
    [{ identityCircuits: [icircuit("C1", "DB-1", { description: " " })] }, /Circuit 1 description: enter the identifier/],
    [{ identityDocuments: [idoc("E-01"), idoc("E-01", "schedule")] }, /Document 2: E-01 is listed more than once/],
    [{ identityDocuments: [idoc("E-01", "drawing", { revision: "" })] }, /Document 1 revision: enter the identifier/],
    [{ identityAliases: [{ documentId: "E-01", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "" }] }, /Alias 1 source reference: enter the identifier/],
    [{ identityReferences: [iref("ZZ", "C1")] }, /Reference 1 document: ZZ is not in the list of drawings and schedules/],
    [{ identityReferences: [iref("E-01", "")] }, /Reference 1 circuit: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateElectricalForm(iform(over)), message);
});

test("blank identity rows are skipped and an older saved draft without them still opens", () => {
  assert.equal(calculateElectricalForm(form({ identityCircuits: [createEmptyElectricalIdentityCircuit()], identityDocuments: [createEmptyElectricalIdentityDocument()], identityAliases: [createEmptyElectricalIdentityAlias()], identityReferences: [createEmptyElectricalIdentityReference()] })).circuitIdentity, null);
  const { identityCircuits, identityDocuments, identityAliases, identityReferences, ...old } = createEmptyElectricalForm();
  void identityCircuits; void identityDocuments; void identityAliases; void identityReferences;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual([parsed.identityCircuits, parsed.identityDocuments, parsed.identityAliases, parsed.identityReferences], [[], [], [], []]);
});


test("legacy circuit and way records open with phase and equipment marked not stated", () => {
  const legacy = JSON.parse(JSON.stringify(form({
    loads: [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", connectedKw: op("7.1") }],
    boards: [jboard],
    assignments: [{ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId: "C1", wayNumber: "1" }],
  })));
  delete legacy.loads[0].phase;
  delete legacy.boards[0].phaseBalanceThreshold;
  delete legacy.assignments[0].phase;
  delete legacy.assignments[0].deviceId;
  delete legacy.assignments[0].equipmentRatingA;
  delete legacy.assignments[0].equipmentRevision;
  delete legacy.assignments[0].sourceReference;

  const parsed = electricalFormSchema.parse(legacy);
  assert.equal(parsed.loads[0].phase, "not stated");
  assert.deepEqual(parsed.boards[0].phaseBalanceThreshold, { value: "", sourceReference: "" });
  assert.equal(parsed.assignments[0].phase, "not stated");
  assert.equal(parsed.assignments[0].deviceId, "");
  assert.equal(parsed.assignments[0].equipmentRatingA?.value, "");
  assert.equal(parsed.assignments[0].equipmentRevision, "");
  assert.equal(calculateElectricalForm(legacy).circuitBoardJoin!.phaseReconciled, null);
});

test("legacy board and voltage-run records open with supply, submain and power factor marked not stated", () => {
  const legacy = JSON.parse(JSON.stringify(form({
    boards: [jboard],
    loads: [jload("C1", "DB-1")],
    voltageRuns: [voltageRun({ circuitId: "C1" })],
  })));
  delete legacy.boards[0].feedType;
  delete legacy.boards[0].feedFromBoardId;
  delete legacy.boards[0].feedDiversityFactor;
  delete legacy.boards[0].incomingSubmainDropV;
  delete legacy.voltageRuns[0].powerFactor;
  const parsed = electricalFormSchema.parse(legacy);
  assert.equal(parsed.boards[0].feedType, "not stated");
  assert.equal(parsed.boards[0].feedFromBoardId, "");
  assert.deepEqual(parsed.boards[0].feedDiversityFactor, { value: "", sourceReference: "" });
  assert.deepEqual(parsed.boards[0].incomingSubmainDropV, { value: "", sourceReference: "" });
  assert.deepEqual(parsed.voltageRuns[0].powerFactor, { value: "", sourceReference: "" });
  assert.equal(calculateElectricalForm(parsed).loadSchedule?.boards[0].feedType, "not stated");
});

test("board-feed form rolls demand and phases up and adds sourced submain drop to a downstream voltage run", () => {
  const main = { ...jboard, boardId: "MB-1", feedType: "supply" as const };
  const sub = {
    ...jboard, boardId: "SB-2", feedType: "board" as const, feedFromBoardId: "MB-1",
    feedDiversityFactor: op("0.5", "Synthetic feeder diversity note, revision A"),
    incomingSubmainDropV: op("1.25", "Synthetic submain calculation, revision A"),
  };
  const result = calculateElectricalForm(form({
    boards: [main, sub],
    loads: [
      { ...jload("C1", "MB-1"), phase: "L1" as const, connectedKw: op("3.8"), diversityFactor: op("0.5") },
      { ...jload("RG1", "SB-2"), phase: "3-phase" as const, connectedKw: op("13.2"), diversityFactor: op("0.8") },
    ],
    voltageRuns: [voltageRun({ circuitId: "RG1", nominalVoltageV: op("400"), loadCurrentA: op("10.4"), routeLengthM: op("32"), cableMvPerAmpM: op("5"), maxDropPercent: op("5") })],
    identityCircuits: [icircuit("C1", "MB-1"), icircuit("RG1", "SB-2")],
  }));
  const mainResult = result.loadSchedule!.boards.find((board) => board.boardId === "MB-1")!;
  const subResult = result.loadSchedule!.boards.find((board) => board.boardId === "SB-2")!;
  assert.equal(mainResult.directConnectedKw, 3.8);
  assert.equal(mainResult.connectedKw, 17);
  assert.equal(mainResult.demandKw, 8.5);
  assert.ok(Math.abs(mainResult.phaseConnectedKw.L1! - 8.2) < 1e-12);
  assert.ok(Math.abs(mainResult.phaseConnectedKw.L2! - 4.4) < 1e-12);
  assert.ok(Math.abs(mainResult.phaseConnectedKw.L3! - 4.4) < 1e-12);
  assert.equal(subResult.connectedKw, 13.2);
  assert.equal(result.loadSchedule!.connectedKw, 17);
  assert.equal(result.voltageDrop!.runs[0].dropV, 1.664);
  assert.equal(result.voltageDrop!.runs[0].upstreamSubmainDropV, 1.25);
  assert.ok(Math.abs(result.voltageDrop!.runs[0].totalDropV! - 2.914) < 1e-12);
  assert.ok(Math.abs(result.voltageDrop!.runs[0].totalDropPercent! - 0.7285) < 1e-12);
  const diagram = result.singleLineDiagram;
  assert.ok(diagram && diagram.status === "ready");
  if (diagram?.status === "ready") assert.match(diagram.svg, /Supply.*MB-1.*SB-2/);
});

test("board-feed records refuse a missing listed parent and a cycle with a field-specific message", () => {
  assert.throws(() => calculateElectricalForm(form({
    boards: [{ ...jboard, boardId: "SB-2", feedType: "board" as const, feedFromBoardId: "MB-9" }],
    loads: [jload("C1", "SB-2")],
  })), /Board SB-2 feed from: MB-9 is not in the listed boards/);
  assert.throws(() => calculateElectricalForm(form({
    boards: [
      { ...jboard, boardId: "MB-1", feedType: "board" as const, feedFromBoardId: "SB-2" },
      { ...jboard, boardId: "SB-2", feedType: "board" as const, feedFromBoardId: "MB-1" },
    ],
    loads: [jload("C1", "SB-2")],
  })), /Board feed cycle includes MB-1, SB-2/);
  assert.throws(() => calculateElectricalForm(form({
    boards: [
      { ...jboard, boardId: "MB-1", feedType: "supply" as const },
      { ...jboard, boardId: "SB-2", feedType: "board" as const, feedFromBoardId: "MB-1", incomingSubmainDropV: op("1.25", "") },
    ],
    loads: [jload("C1", "SB-2")],
  })), /Board 2 incoming submain drop: enter the source reference/);
});

test("an older saved electrical draft opens with empty cable sizing state", () => {
  const { cableSizing, ...old } = createEmptyElectricalForm();
  void cableSizing;
  const parsed = electricalFormSchema.parse(old);
  assert.deepEqual(parsed.cableSizing, createEmptyElectricalForm().cableSizing);
});
