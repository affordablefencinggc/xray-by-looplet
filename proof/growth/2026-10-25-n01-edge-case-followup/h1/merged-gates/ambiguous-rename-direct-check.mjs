import assert from "node:assert/strict";
import { createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalIdentityCircuit, createEmptyElectricalLoad } from "../../../../../src/studio/industries/electrical/electricalForm.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "../../../../../src/studio/industries/electrical/electricalCircuitRename.ts";

const form = createEmptyElectricalForm();
form.identityCircuits = [
  { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-1" },
  { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-2" },
];
form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "DUP-1", boardId: "DB-1" }];
form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "DUP-1", boardId: "DB-1", wayNumber: "1" }];
form.containmentRoutes = [{ routeId: "R-1", circuitIds: "DUP-1", allowanceM: { value: "", sourceReference: "" } }];
form.calculated = true;
const before = structuredClone(form);
const refusal = electricalCircuitRenameError(form, 0, "DUP-1", "UNIQUE-1");
assert.match(refusal ?? "", /appears more than once.*cannot be renamed without ambiguity/);
const result = renameElectricalCircuit(form, 0, "DUP-1", "UNIQUE-1");
assert.deepEqual(result, before);
assert.equal(result, form, "refusal returns the original form object");
console.log("PASS duplicate source circuit id is refused without changing registry, load, way, route, or calculated state");
