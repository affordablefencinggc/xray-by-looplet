import assert from "node:assert/strict";
import test from "node:test";
import { buildElectricalSingleLineDiagram } from "./singleLineDiagram.ts";
import { createEmptyElectricalForm, createEmptyElectricalIdentityCircuit, createEmptyElectricalLoad, createEmptyElectricalAssignment } from "./electricalForm.ts";
import { renameElectricalCircuit } from "./electricalCircuitRename.ts";
import { calculateElectricalForm } from "./electricalForm.ts";
import { electricalIssueSentence } from "./electricalIssueText.ts";

const diagramInput = () => ({
  circuits: [{ circuitId: "L-01", boardId: "DB-1", description: "Kitchen lighting", sourceReference: "SYNTHETIC circuit list row 2" }],
  boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board schedule row 1" }],
  assignments: [{ boardId: "DB-1", circuitId: "L-01", wayNumber: 3, sourceReference: "SYNTHETIC way schedule row 4" }],
  loads: [{ circuitId: "L-01", boardId: "DB-1", connectedKw: 1.25, sourceReference: "SYNTHETIC load schedule row 3" }],
});

test("single-line SVG contains sourced source, board, way, circuit and load nodes labelled by circuit id", () => {
  const result = buildElectricalSingleLineDiagram(diagramInput());
  if (result.status !== "ready") throw new Error(result.message);
  assert.equal(result.nodeCount, 5);
  for (const kind of ["source", "board", "way", "circuit", "load"]) {
    assert.match(result.svg, new RegExp(`data-node-kind="${kind}" data-circuit-id="L-01"`));
  }
  assert.match(result.svg, /SYNTHETIC circuit list row 2/);
  assert.match(result.svg, /SYNTHETIC board schedule row 1/);
  assert.match(result.svg, /SYNTHETIC way schedule row 4/);
  assert.match(result.svg, /SYNTHETIC load schedule row 3/);
  assert.match(result.svg, /1\.25 kW/);
  assert.match(result.svg, /<title id="electrical-diagram-title">Electrical single-line view from entered records<\/title>/);
});

test("single-line SVG escapes user text and marks missing ways and loads as unknown", () => {
  const input = diagramInput();
  input.circuits[0].description = "Kitchen <lights> & outlets";
  input.circuits[0].sourceReference = "Sheet A & B";
  input.assignments = [];
  input.loads = [];
  const result = buildElectricalSingleLineDiagram(input);
  if (result.status !== "ready") throw new Error(result.message);
  assert.match(result.svg, /Kitchen &lt;lights&gt; &amp; outlets/);
  assert.match(result.svg, /Way not assigned/);
  assert.match(result.svg, /Load not supplied/);
  assert.doesNotMatch(result.svg, /<lights>/);
});

test("renaming a registry circuit updates locally owned schedules and typed mentions but preserves imported CSV mentions", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "C1", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry" }];
  form.identityDocuments = [{ kind: "drawing", documentId: "D-1", revision: "A" }, { kind: "schedule", documentId: "S-1", revision: "A" }];
  form.identityReferences = [
    { documentId: "D-1", circuitId: "C1", boardId: "DB-1" },
    { documentId: "S-1", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from old.csv, line 2", importedFromCsv: true },
    { documentId: "D-2", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from legacy.csv, line 6" },
  ];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1" }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "C1", boardId: "DB-1", wayNumber: "3" }];
  form.voltageRuns[0].circuitId = "C1";
  form.protectionCircuits = [{ circuitId: "C1", designCurrentA: { value: "", sourceReference: "" }, cableCapacityA: { value: "", sourceReference: "" }, prospectiveFaultKa: { value: "", sourceReference: "" } }];
  form.protectionDevices = [{ deviceId: "CB-1", circuitId: "C1", upstreamDeviceId: "", ratingA: { value: "", sourceReference: "" }, breakingCapacityKa: { value: "", sourceReference: "" } }];
  form.earthingCircuits = [{ circuitId: "C1", protectiveConductorMm2: { value: "", sourceReference: "" }, requiredMinimumMm2: { value: "", sourceReference: "" } }];
  form.testRequirements = [{ circuitId: "C1", testType: "Continuity", direction: "at-most", limit: { value: "", sourceReference: "" }, unit: "ohm" }];
  form.testResults = [{ resultId: "T-1", circuitId: "C1", testType: "Continuity", measured: "", unit: "ohm", testedOn: "", testedBy: "", instrumentId: "" }];
  form.containmentRoutes = [{ routeId: "R-1", circuitIds: "C1, C10", allowanceM: { value: "", sourceReference: "" } }];
  form.calculated = true;
  const before = structuredClone(form);
  const renamed = renameElectricalCircuit(form, 0, "C1", "C11");

  assert.equal(form.identityCircuits[0].circuitId, "C1");
  assert.equal(renamed.identityCircuits[0].circuitId, "C11");
  assert.equal(renamed.loads[0].circuitId, "C11");
  assert.equal(renamed.assignments[0].circuitId, "C11");
  assert.equal(renamed.voltageRuns[0].circuitId, "C11");
  assert.equal(renamed.protectionCircuits[0].circuitId, "C11");
  assert.equal(renamed.protectionDevices[0].circuitId, "C11");
  assert.equal(renamed.earthingCircuits[0].circuitId, "C11");
  assert.equal(renamed.testRequirements[0].circuitId, "C11");
  assert.equal(renamed.testResults[0].circuitId, "C11");
  assert.equal(renamed.identityReferences[0].circuitId, "C11");
  assert.equal(renamed.identityReferences[1].circuitId, "C1");
  assert.equal(renamed.identityReferences[1].sourceReference, "Imported from old.csv, line 2");
  assert.equal(renamed.identityReferences[2].circuitId, "C1", "legacy imported rows remain external even without the newer marker");
  assert.equal(renamed.containmentRoutes[0].circuitIds, "C11, C10");
  assert.equal(renamed.calculated, false);
  assert.deepEqual(form, before);
});

test("single-line diagram refuses an unbounded set of way branches with a plain limit", () => {
  const input = diagramInput();
  input.assignments = Array.from({ length: 301 }, (_, index) => ({ boardId: "DB-1", circuitId: "L-01", wayNumber: index + 1, sourceReference: "" }));
  const result = buildElectricalSingleLineDiagram(input);
  assert.deepEqual(result, { status: "limit-exceeded", rowCount: 301, message: "The single-line view is limited to 300 circuit-way rows; 301 rows are listed." });
});

test("stale imported mention names its CSV source after registry rename and recalculation", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "C1", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry" }];
  form.identityDocuments = [{ kind: "schedule", documentId: "S-1", revision: "A" }];
  form.identityReferences = [{ documentId: "S-1", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from stale.csv, line 8", importedFromCsv: true }];
  form.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "Synthetic board schedule", phaseBalanceThreshold: { value: "", sourceReference: "" } }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "C1", boardId: "DB-1", wayNumber: "3" }];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", phase: "L1", connectedKw: { value: "1.25", sourceReference: "Synthetic load schedule" } }];
  const renamed = renameElectricalCircuit(form, 0, "C1", "C9");
  const result = calculateElectricalForm(renamed);
  const stale = result.circuitIdentity!.issues.find(issue => issue.kind === "unknown-circuit");
  assert.deepEqual(stale, { kind: "unknown-circuit", documentId: "S-1", circuitId: "C1", sourceReference: "Imported from stale.csv, line 8" });
  assert.match(electricalIssueSentence(stale!), /Imported from stale\.csv, line 8/);
  assert.ok(result.singleLineDiagram?.status === "ready");
  assert.equal(result.boardSchedule!.assignments[0].circuitId, "C9");
  assert.deepEqual(result.loadSchedule!.boards[0].circuitIds, ["C9"]);
  assert.match(result.singleLineDiagram.svg, /C9/);
  assert.doesNotMatch(result.singleLineDiagram.svg, /C1/);
});