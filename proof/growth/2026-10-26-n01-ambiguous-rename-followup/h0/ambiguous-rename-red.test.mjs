import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyElectricalForm, createEmptyElectricalIdentityCircuit, createEmptyElectricalLoad, createEmptyElectricalAssignment, createEmptyElectricalContainmentRoute } from "../../../../src/studio/industries/electrical/electricalForm.ts";
import { renameElectricalCircuit } from "./baseline-electricalCircuitRename.ts";

test("baseline refuses ambiguous id without mutation", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-1", description: "First circuit", sourceReference: "Synthetic registry row 1" },
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-1", description: "Second circuit", sourceReference: "Synthetic registry row 2" },
  ];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "DUP-1", boardId: "DB-1", connectedKw: { value: "2.4", sourceReference: "Synthetic load row 1" } }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "DUP-1", boardId: "DB-1", wayNumber: "4" }];
  form.containmentRoutes = [{ ...createEmptyElectricalContainmentRoute(), routeId: "R-1", circuitIds: "DUP-1, DUP-10" }];
  form.calculated = true;
  const before = structuredClone(form);
  const renamed = renameElectricalCircuit(form, 0, "DUP-1", "UNIQUE-1");
  assert.equal(renamed, form);
  assert.deepEqual(form, before);
});
