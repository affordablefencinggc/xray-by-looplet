import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyElectricalEarthingCircuit,
  createEmptyElectricalForm,
  electricalFormSchema,
  evaluateElectricalForm,
  type ElectricalForm,
} from "./electricalForm.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "./electricalCircuitRename.ts";

// N-01 (2026-11-08): the registry rename promises to carry the new id into every record that names the circuit. The N-01 analysis put one id into every record type the form can hold a circuit id in
// and found the containment cable table row left behind, so the next calculation stopped ("the supplied cable table has no diameter row for C9"). One test per record type, so a red run says which one.

const OLD = "C1";
const NEW = "C9";
const op = (value: string) => ({ value, sourceReference: "SYNTHETIC test figure" });
const blank = () => ({ value: "", sourceReference: "" });
const board = () => ({ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board note", phaseBalanceThreshold: blank(), feedType: "not stated" as const, feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() });
const cableRow = (cableId: string, circuitId: string) => ({ cableId, circuitId, count: "2", diameterMm: op("12") });

/** A form that holds OLD in every record type that can hold a circuit id, one of the two mentions imported from a CSV. */
function everywhere(): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.voltageRuns = [{ circuitId: OLD, nominalVoltageV: op("230"), loadCurrentA: op("10"), routeLengthM: op("20"), cableMvPerAmpM: op("4.4"), maxDropPercent: op("5"), powerFactor: op("1") }];
  f.boards = [board()];
  f.loads = [{ circuitId: OLD, boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.assignments = [{ boardId: "DB-1", circuitId: OLD, wayNumber: "1", phase: "L1", deviceId: "MCB-1", equipmentRatingA: op("16"), equipmentRevision: "A", sourceReference: "SYNTHETIC" }];
  f.protectionCircuits = [{ circuitId: OLD, designCurrentA: op("10"), cableCapacityA: op("20"), prospectiveFaultKa: op("3") }];
  f.protectionDevices = [{ deviceId: "MCB-1", circuitId: OLD, upstreamDeviceId: "", ratingA: op("16"), breakingCapacityKa: op("6") }];
  f.earthingCircuits = [{ ...createEmptyElectricalEarthingCircuit(), circuitId: OLD, conductorId: "PE-1", criteriaDocumentId: "CRIT-1" }];
  f.testRequirements = [{ circuitId: OLD, testType: "insulation", direction: "at-least", limit: op("1"), unit: "MOhm" }];
  f.testResults = [{ resultId: "T1", circuitId: OLD, testType: "insulation", measured: "2", unit: "MOhm", testedOn: "2026-11-08", testedBy: "Synthetic Tester", instrumentId: "INS-1" }];
  f.identityCircuits = [{ circuitId: OLD, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC" }];
  f.identityDocuments = [{ kind: "drawing", documentId: "E-101", revision: "A" }, { kind: "schedule", documentId: "S-01", revision: "A" }];
  f.identityAliases = [{ documentId: "E-101", aliasId: "OLD-C1", circuitId: OLD, sourceReference: "SYNTHETIC alias note" }];
  f.identityReferences = [
    { documentId: "E-101", circuitId: OLD, boardId: "DB-1" },
    { documentId: "S-01", circuitId: OLD, boardId: "DB-1", sourceReference: "Imported from schedule.csv, line 2", importedFromCsv: true },
  ];
  f.containmentRoutes = [{ routeId: "R1", circuitIds: `${OLD}, C7`, allowanceM: op("1"), planBinding: null, usableAreaMm2: op("1000"), maximumFillPercent: op("40") }];
  f.containmentSegments = [{ routeId: "R1", segmentId: "S1", lengthM: op("10") }];
  f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC test table", cables: [cableRow("CAB-1", OLD)] };
  return electricalFormSchema.parse(f);
}

/** A small design the worksheet can calculate: one circuit, one route, one cable table row. */
function containmentDesign(circuitIdInCableTable = OLD): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = [board()];
  f.loads = [{ circuitId: OLD, boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = [{ circuitId: OLD, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC" }];
  f.containmentRoutes = [{ routeId: "R1", circuitIds: OLD, allowanceM: op("1"), planBinding: null, usableAreaMm2: op("1000"), maximumFillPercent: op("40") }];
  f.containmentSegments = [{ routeId: "R1", segmentId: "S1", lengthM: op("10") }];
  f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC test table", cables: [cableRow("CAB-1", circuitIdInCableTable)] };
  return electricalFormSchema.parse(f);
}
const fillOf = (evaluation: ReturnType<typeof evaluateElectricalForm>): number | undefined =>
  (evaluation.result?.containment as unknown as { routes: Array<{ fill?: { fillPercent: number } | null }> } | null | undefined)?.routes?.[0]?.fill?.fillPercent;

/** The paths of every string in the form that is the id, or one item of a comma list that is the id, compared without case. */
function holders(value: unknown, id: string, path = "form", out: string[] = []): string[] {
  const key = id.trim().toUpperCase();
  if (typeof value === "string") { if (value.split(",").some(part => part.trim().toUpperCase() === key)) out.push(path); }
  else if (Array.isArray(value)) value.forEach((item, index) => holders(item, id, `${path}[${index}]`, out));
  else if (value && typeof value === "object") for (const [name, item] of Object.entries(value)) holders(item, id, `${path}.${name}`, out);
  return out;
}

const RECORD_TYPES: Array<{ name: string; ids: (form: ElectricalForm) => string[] }> = [
  { name: "voltage-drop runs", ids: form => form.voltageRuns.map(row => row.circuitId) },
  { name: "load schedule rows", ids: form => form.loads.map(row => row.circuitId) },
  { name: "way assignments", ids: form => form.assignments.map(row => row.circuitId) },
  { name: "protection circuits", ids: form => form.protectionCircuits.map(row => row.circuitId) },
  { name: "protection devices", ids: form => form.protectionDevices.map(row => row.circuitId) },
  { name: "earthing circuits", ids: form => form.earthingCircuits.map(row => row.circuitId) },
  { name: "required tests", ids: form => form.testRequirements.map(row => row.circuitId) },
  { name: "test results", ids: form => form.testResults.map(row => row.circuitId) },
  { name: "circuit list rows", ids: form => form.identityCircuits.map(row => row.circuitId) },
  { name: "document aliases (the listed circuit each points at)", ids: form => form.identityAliases.map(row => row.circuitId) },
  { name: "typed drawing and schedule mentions", ids: form => form.identityReferences.filter(row => row.importedFromCsv !== true).map(row => row.circuitId) },
  { name: "containment route circuit lists", ids: form => form.containmentRoutes.flatMap(row => row.circuitIds.split(",").map(part => part.trim())) },
  { name: "containment cable table rows", ids: form => form.containmentCableTable.cables.map(row => row.circuitId) },
];

for (const recordType of RECORD_TYPES) {
  test(`N-01 rename: renaming a circuit list row reaches the ${recordType.name}`, () => {
    const form = everywhere();
    assert.ok(recordType.ids(form).includes(OLD), "the fixture holds the old id in this record type");
    const renamed = renameElectricalCircuit(form, 0, OLD, NEW);
    assert.ok(recordType.ids(renamed).includes(NEW), `the ${recordType.name} hold the new id`);
    assert.ok(!recordType.ids(renamed).includes(OLD), `the ${recordType.name} no longer hold the old id`);
  });
}

test("N-01 rename: an imported CSV mention keeps the id it was imported with, so a stale external id stays reportable", () => {
  const renamed = renameElectricalCircuit(everywhere(), 0, OLD, NEW);
  const imported = renamed.identityReferences.filter(row => row.importedFromCsv === true);
  assert.deepEqual(imported.map(row => row.circuitId), [OLD]);
  assert.equal(imported[0]?.sourceReference, "Imported from schedule.csv, line 2");
});

test("N-01 rename: after a rename no record but the imported mention holds the old id (a record type added later is caught here)", () => {
  const renamed = renameElectricalCircuit(everywhere(), 0, OLD, NEW);
  assert.deepEqual(holders(renamed, OLD), ["form.identityReferences[1].circuitId"]);
});

test("N-01 rename: the next calculation gives the containment fill it gave before the rename", () => {
  const before = evaluateElectricalForm(containmentDesign());
  assert.equal(before.error, "");
  const fillBefore = fillOf(before);
  assert.equal(typeof fillBefore, "number");
  const after = evaluateElectricalForm(renameElectricalCircuit(containmentDesign(), 0, OLD, NEW));
  assert.equal(after.error, "", "the renamed worksheet still calculates");
  assert.equal(fillOf(after), fillBefore);
});

test("N-01 rename: every cable table row of the circuit follows, without case, and the row of another circuit stays", () => {
  const form = containmentDesign();
  form.containmentCableTable = { ...form.containmentCableTable, cables: [cableRow("CAB-1", OLD), cableRow("CAB-2", "c1"), cableRow("CAB-3", "C2")] };
  const renamed = renameElectricalCircuit(form, 0, OLD, NEW);
  assert.deepEqual(renamed.containmentCableTable.cables.map(row => row.circuitId), [NEW, NEW, "C2"]);
  assert.deepEqual(renamed.containmentCableTable.cables.map(row => row.cableId), ["CAB-1", "CAB-2", "CAB-3"], "only the circuit id of a row changes");
});

test("N-01 rename: a cable table row counts as a reference, so a circuit cannot be renamed onto the id of another circuit's cable row", () => {
  const form = containmentDesign();
  form.containmentCableTable = { ...form.containmentCableTable, cables: [cableRow("CAB-1", OLD), cableRow("CAB-9", "C7")] };
  const refusal = electricalCircuitRenameError(form, 0, OLD, "C7");
  assert.match(refusal ?? "", /appears in another record/);
  assert.equal(renameElectricalCircuit(form, 0, OLD, "C7"), form, "a refused rename returns the original form");
});

test("N-01 rename: a new listed row (no id yet) can still take an id that only the cable table carries", () => {
  const form = containmentDesign("C7");
  form.identityCircuits = [...form.identityCircuits, { circuitId: "", boardId: "DB-1", description: "", sourceReference: "" }];
  assert.equal(electricalCircuitRenameError(form, form.identityCircuits.length - 1, "", "C7"), null);
});

// Recovery of a saved duplicate row: the row takes the id a same-board schedule record carries, and nothing else changes. A route, or now a cable row, that also names that id makes it ambiguous.
function duplicateRowDesign(withCableRowFor?: string): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = [board()];
  f.loads = [{ circuitId: "SYNTH-LGT-2", boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = [
    { circuitId: "SYNTH-PUMP-1", boardId: "DB-1", description: "Synthetic pump", sourceReference: "SYNTHETIC" },
    { circuitId: "SYNTH-PUMP-1", boardId: "DB-1", description: "Synthetic pump again", sourceReference: "SYNTHETIC" },
  ];
  if (withCableRowFor) f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC test table", cables: [cableRow("CAB-1", withCableRowFor)] };
  return electricalFormSchema.parse(f);
}

test("N-01 rename: a saved duplicate row adopts a same-board schedule id when only the load schedule carries it", () => {
  const form = duplicateRowDesign();
  assert.equal(electricalCircuitRenameError(form, 1, "SYNTH-PUMP-1", "SYNTH-LGT-2"), null);
  const adopted = renameElectricalCircuit(form, 1, "SYNTH-PUMP-1", "SYNTH-LGT-2");
  assert.deepEqual(adopted.identityCircuits.map(row => row.circuitId), ["SYNTH-PUMP-1", "SYNTH-LGT-2"]);
  assert.deepEqual(adopted.loads.map(row => row.circuitId), ["SYNTH-LGT-2"], "the linked records stay as entered");
});

test("N-01 rename: a saved duplicate row does not adopt an id a cable table row also carries (the cable table has no board, like a route)", () => {
  const form = duplicateRowDesign("SYNTH-LGT-2");
  assert.match(electricalCircuitRenameError(form, 1, "SYNTH-PUMP-1", "SYNTH-LGT-2") ?? "", /appears in another record/);
});
