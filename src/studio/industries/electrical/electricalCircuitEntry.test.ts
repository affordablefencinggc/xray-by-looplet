import assert from "node:assert/strict";
import test from "node:test";
import {
  addElectricalCircuitEntry,
  addElectricalCircuitVoltageRun,
  buildElectricalCircuitEntryRows,
  renameElectricalCircuitEntry,
  updateElectricalCircuitEntry,
} from "./electricalCircuitEntry.ts";
import {
  createEmptyElectricalAssignment,
  createEmptyElectricalForm,
  createEmptyElectricalIdentityCircuit,
  createEmptyElectricalLoad,
  createEmptyElectricalVoltageRun,
  electricalFormSchema,
  type ElectricalForm,
} from "./electricalForm.ts";

const operand = (value: string, sourceReference: string) => ({ value, sourceReference });
const form = (over: Partial<ElectricalForm> = {}): ElectricalForm => ({ ...createEmptyElectricalForm(), voltageRuns: [], ...over });

test("old saved circuit details open as one derived row without a draft migration", () => {
  const legacy = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1", description: "Synthetic light", sourceReference: "synthetic circuit list" }],
    loads: [{
      ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", phase: "L1",
      connectedKw: operand("2.5", "synthetic load schedule, row 1"),
      diversityFactor: operand("0.7", "synthetic diversity note, row 1"),
    }],
    assignments: [{
      ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4",
      phase: "L1", deviceId: "CB-SYN-1", equipmentRatingA: operand("16", "synthetic equipment list"),
      equipmentRevision: "SYNTH-A", sourceReference: "synthetic way schedule",
    }],
    voltageRuns: [{
      ...createEmptyElectricalVoltageRun(), circuitId: "LIGHT-1",
      nominalVoltageV: operand("230", "synthetic supply note"),
      loadCurrentA: operand("10", "synthetic current note"),
      routeLengthM: operand("18", "synthetic route note"),
      cableMvPerAmpM: operand("3", "synthetic cable data"),
      maxDropPercent: operand("4", "synthetic project limit"),
    }],
  });
  const serializedBefore = JSON.stringify(legacy);
  const parsed = electricalFormSchema.parse(JSON.parse(serializedBefore));

  const rows = buildElectricalCircuitEntryRows(parsed);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].circuitId, "LIGHT-1");
  assert.equal(rows[0].boardId, "DB-1");
  assert.equal(rows[0].connectedKw.value, "2.5");
  assert.equal(rows[0].loadSourceReference, "synthetic load schedule, row 1");
  assert.equal(rows[0].phase, "L1");
  assert.equal(rows[0].wayNumber, "4");
  assert.equal(rows[0].voltageRunCount, 1);
  assert.equal(rows[0].editBlockReason, null);
  assert.deepEqual(parsed.loads, legacy.loads);
  assert.deepEqual(parsed.assignments, legacy.assignments);
  assert.deepEqual(parsed.voltageRuns, legacy.voltageRuns);
  assert.deepEqual(parsed.identityCircuits, legacy.identityCircuits);
  assert.equal("circuitEntries" in parsed, false);
});

test("editing a single entry updates its load, way, and board records and preserves detailed values", () => {
  const start = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1", description: "Synthetic light", sourceReference: "synthetic circuit list" }],
    loads: [{
      ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", phase: "L1",
      connectedKw: operand("2.5", "synthetic load schedule"),
      diversityFactor: operand("0.7", "synthetic diversity note"),
    }],
    assignments: [{
      ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4",
      phase: "L1", deviceId: "CB-SYN-1", equipmentRatingA: operand("16", "synthetic equipment list"),
      equipmentRevision: "SYNTH-A", sourceReference: "synthetic way schedule",
    }],
    voltageRuns: [{
      ...createEmptyElectricalVoltageRun(), circuitId: "LIGHT-1",
      nominalVoltageV: operand("230", "synthetic supply note"),
      loadCurrentA: operand("10", "synthetic current note"),
      routeLengthM: operand("18", "synthetic route note"),
      cableMvPerAmpM: operand("3", "synthetic cable data"),
      maxDropPercent: operand("4", "synthetic project limit"),
    }],
  });
  const runBefore = structuredClone(start.voltageRuns[0]);

  const result = updateElectricalCircuitEntry(start, "LIGHT-1", {
    boardId: "DB-2",
    connectedKw: operand("3.1", "synthetic revised load schedule"),
    phase: "L3",
    wayNumber: "2",
  });

  assert.equal(result.error, null);
  assert.equal(result.value.loads[0].boardId, "DB-2");
  assert.equal(result.value.loads[0].connectedKw.value, "3.1");
  assert.equal(result.value.loads[0].connectedKw.sourceReference, "synthetic revised load schedule");
  assert.deepEqual(result.value.loads[0].diversityFactor, operand("0.7", "synthetic diversity note"));
  assert.equal(result.value.assignments[0].boardId, "DB-2");
  assert.equal(result.value.assignments[0].wayNumber, "2");
  assert.equal(result.value.assignments[0].phase, "L3");
  assert.equal(result.value.assignments[0].deviceId, "CB-SYN-1");
  assert.equal(result.value.assignments[0].equipmentRevision, "SYNTH-A");
  assert.equal(result.value.identityCircuits[0].boardId, "DB-2");
  assert.deepEqual(result.value.voltageRuns[0], runBefore);
  assert.equal(result.value.calculated, false);
});

test("a new row writes a sourced load and a way; a requested voltage run starts blank", () => {
  const result = addElectricalCircuitEntry(form(), {
    circuitId: "FAN-1", boardId: "DB-1", connectedKw: "0.7",
    loadSourceReference: "synthetic equipment schedule", wayNumber: "3",
    phase: "3-phase", includeVoltageDrop: true,
  });

  assert.equal(result.error, null);
  assert.equal(result.value.loads.length, 1);
  assert.deepEqual(result.value.loads[0], {
    ...createEmptyElectricalLoad(), circuitId: "FAN-1", boardId: "DB-1", phase: "3-phase",
    connectedKw: operand("0.7", "synthetic equipment schedule"),
  });
  assert.equal(result.value.assignments.length, 1);
  assert.equal(result.value.assignments[0].boardId, "DB-1");
  assert.equal(result.value.assignments[0].circuitId, "FAN-1");
  assert.equal(result.value.assignments[0].wayNumber, "3");
  assert.equal(result.value.assignments[0].phase, "not stated");
  assert.equal(result.value.voltageRuns.length, 1);
  assert.equal(result.value.voltageRuns[0].circuitId, "FAN-1");
  assert.equal(result.value.voltageRuns[0].routeLengthM.value, "");
  assert.equal(result.value.voltageRuns[0].routeLengthM.sourceReference, "");
  assert.equal(buildElectricalCircuitEntryRows(result.value)[0].voltageRunCount, 1);
});

test("new rows refuse missing sources, empty ids, duplicate ids, and overlong ids unchanged", () => {
  const start = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1" }],
    loads: [{ ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", connectedKw: operand("2.5", "synthetic load schedule") }],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4" }],
  });
  const before = structuredClone(start);
  const baseDraft = {
    boardId: "DB-1", connectedKw: "0.7", loadSourceReference: "synthetic schedule",
    wayNumber: "3", phase: "L1" as const, includeVoltageDrop: false,
  };

  for (const circuitId of ["", "light-1", "X".repeat(1001)]) {
    const result = addElectricalCircuitEntry(start, { ...baseDraft, circuitId });
    assert.ok(result.error, "expected the " + circuitId.length + "-character circuit id to be refused");
    assert.deepEqual(result.value, before);
  }

  const missingSource = addElectricalCircuitEntry(start, { ...baseDraft, circuitId: "FAN-1", loadSourceReference: "" });
  assert.match(missingSource.error ?? "", /source reference/i);
  assert.deepEqual(missingSource.value, before);
});

test("an existing optional voltage run can be added without replacing its peers", () => {
  const start = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1" }],
    voltageRuns: [createEmptyElectricalVoltageRun()],
  });
  const result = addElectricalCircuitVoltageRun(start, "LIGHT-1");

  assert.equal(result.error, null);
  assert.equal(result.value.voltageRuns.length, 2);
  assert.equal(result.value.voltageRuns[0], start.voltageRuns[0]);
  assert.equal(result.value.voltageRuns[1].circuitId, "LIGHT-1");
});

test("duplicate or conflicting legacy rows stay visible below and refuse table edits unchanged", () => {
  const start = form({
    loads: [
      { ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", connectedKw: operand("2.5", "synthetic load row 1") },
      { ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", connectedKw: operand("1.2", "synthetic load row 2") },
    ],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4" }],
  });
  const before = structuredClone(start);
  const row = buildElectricalCircuitEntryRows(start)[0];

  assert.equal(buildElectricalCircuitEntryRows(start).length, 1);
  assert.match(row.editBlockReason ?? "", /2 load rows/);
  const result = updateElectricalCircuitEntry(start, "LIGHT-1", { connectedKw: operand("9", "synthetic replacement") });
  assert.match(result.error ?? "", /2 load rows/);
  assert.deepEqual(result.value, before);
});

test("circuit id edits refuse empty, duplicate, and overlong values without changing records", () => {
  const start = form({
    identityCircuits: [
      { ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1" },
      { ...createEmptyElectricalIdentityCircuit(), circuitId: "PUMP-1", boardId: "DB-1" },
    ],
    loads: [
      { ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1", connectedKw: operand("2.5", "synthetic load row 1") },
      { ...createEmptyElectricalLoad(), circuitId: "PUMP-1", boardId: "DB-1", connectedKw: operand("1.2", "synthetic load row 2") },
    ],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4" }],
  });
  const before = structuredClone(start);

  for (const nextId of ["", "PUMP-1", "X".repeat(1001)]) {
    const result = renameElectricalCircuitEntry(start, "LIGHT-1", nextId);
    assert.ok(result.error, "expected " + nextId.length + " character id to be refused");
    assert.deepEqual(result.value, before);
  }
});

test("a circuit id edit renames linked local records and keeps imported mentions as supplied", () => {
  const start = form({
    identityCircuits: [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LIGHT-1", boardId: "DB-1" }],
    identityReferences: [
      { documentId: "E-01", circuitId: "LIGHT-1", boardId: "DB-1" },
      { documentId: "E-01", circuitId: "LIGHT-1", boardId: "DB-1", importedFromCsv: true, sourceReference: "Imported from old.csv, line 3" },
    ],
    loads: [{ ...createEmptyElectricalLoad(), circuitId: "LIGHT-1", boardId: "DB-1" }],
    assignments: [{ ...createEmptyElectricalAssignment(), circuitId: "LIGHT-1", boardId: "DB-1", wayNumber: "4" }],
    voltageRuns: [{ ...createEmptyElectricalVoltageRun(), circuitId: "LIGHT-1" }],
    containmentRoutes: [{ routeId: "R-1", circuitIds: "LIGHT-1, OTHER-1", allowanceM: operand("0", "synthetic route list") }],
  });

  const result = renameElectricalCircuitEntry(start, "LIGHT-1", "LIGHT-2");

  assert.equal(result.error, null);
  assert.equal(result.value.identityCircuits[0].circuitId, "LIGHT-2");
  assert.equal(result.value.loads[0].circuitId, "LIGHT-2");
  assert.equal(result.value.assignments[0].circuitId, "LIGHT-2");
  assert.equal(result.value.voltageRuns[0].circuitId, "LIGHT-2");
  assert.equal(result.value.identityReferences[0].circuitId, "LIGHT-2");
  assert.equal(result.value.identityReferences[1].circuitId, "LIGHT-1");
  assert.equal(result.value.containmentRoutes[0].circuitIds, "LIGHT-2, OTHER-1");
});
