import assert from "node:assert/strict";
import test from "node:test";
import { checkCircuitIdentity } from "./circuitRegistry.ts";

const circuit = (id: string, boardId = "DB-1") => ({ id, boardId, description: `Synthetic circuit ${id}`, sourceReference: "Synthetic schedule, revision A" });
const doc = (documentId: string, references: Array<{ circuitId: string; boardId: string }>) => ({ documentId, revision: "A", references });
const ref = (circuitId: string, boardId = "DB-1") => ({ circuitId, boardId });

const clean = () => ({
  circuits: [circuit("C1"), circuit("C2")],
  drawings: [doc("E-101", [ref("C1"), ref("C2")])],
  schedules: [doc("SCH-1", [ref("C1"), ref("C2")])],
});

test("no drawings or schedules means circuit identity cannot be compared", () => {
  const input = clean();
  input.drawings = [];
  input.schedules = [];
  const result = checkCircuitIdentity(input);
  assert.equal(result.comparisonAvailable, false);
  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues, []);
});

test("matching registry, drawing and schedule is consistent but stays draft", () => {
  const result = checkCircuitIdentity(clean());
  assert.equal(result.consistent, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.circuitCount, 2);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("an explicit sourced alias matches drawing and schedule mentions without changing their source ids", () => {
  const input = {
    ...clean(),
    aliases: [
      { documentId: "E-101", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic drawing key note 4" },
      { documentId: "SCH-1", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic schedule key note 2" },
    ],
  };
  input.drawings[0].references = [ref("OLD-C1"), ref("C2")];
  input.schedules[0].references = [ref("OLD-C1"), ref("C2")];
  const before = structuredClone(input);

  const result = checkCircuitIdentity(input);

  assert.equal(result.consistent, true);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.aliasMappings, input.aliases);
  assert.deepEqual(input, before, "matching must not rewrite the supplied drawing or schedule ids");
});

test("a document-scoped alias is not applied to a different drawing or schedule", () => {
  const input = {
    ...clean(),
    aliases: [{ documentId: "E-101", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic drawing key note 4" }],
  };
  input.drawings[0].references = [ref("OLD-C1"), ref("C2")];
  input.schedules[0].references = [ref("OLD-C1"), ref("C2")];

  const result = checkCircuitIdentity(input);

  assert.equal(result.consistent, false);
  assert.ok(result.issues.some(issue => issue.kind === "unknown-circuit" && issue.documentId === "SCH-1" && issue.circuitId === "OLD-C1"));
  assert.ok(result.issues.some(issue => issue.kind === "not-on-any-schedule" && issue.circuitId === "C1"));
});

test("an alias for an unlisted source document is reported and never applied", () => {
  const input = {
    ...clean(),
    aliases: [{ documentId: "E-999", aliasId: "OLD-C1", circuitId: "C1", sourceReference: "Synthetic note" }],
  };

  const result = checkCircuitIdentity(input);

  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues, [{ kind: "unknown-alias-document", documentId: "E-999", aliasId: "OLD-C1" }]);
});

test("duplicate, dangling and circuit-colliding aliases are reported instead of guessed", () => {
  const input = {
    ...clean(),
    aliases: [
      { documentId: "E-101", aliasId: "LEGACY", circuitId: "C1", sourceReference: "Synthetic note 1" },
      { documentId: "E-101", aliasId: "LEGACY", circuitId: "C2", sourceReference: "Synthetic note 2" },
      { documentId: "E-101", aliasId: "ORPHAN", circuitId: "MISSING", sourceReference: "Synthetic note 3" },
      { documentId: "E-101", aliasId: "C2", circuitId: "C1", sourceReference: "Synthetic note 4" },
    ],
  };
  input.drawings[0].references = [ref("LEGACY")];

  const result = checkCircuitIdentity(input);

  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues.filter(issue => issue.kind.endsWith("alias") || issue.kind.includes("alias-")).map(issue => issue.kind), [
    "duplicate-alias",
    "unknown-alias-circuit",
    "alias-collides-with-circuit",
  ]);
  assert.ok(result.issues.some(issue => issue.kind === "unknown-circuit" && issue.circuitId === "LEGACY"));
});

test("a circuit missing from the schedule is reported", () => {
  const input = clean();
  input.schedules[0].references = [ref("C1")];
  const result = checkCircuitIdentity(input);
  assert.deepEqual(result.issues, [{ kind: "not-on-any-schedule", circuitId: "C2" }]);
});

test("a circuit missing from every drawing is reported", () => {
  const input = clean();
  input.drawings[0].references = [ref("C2")];
  assert.deepEqual(checkCircuitIdentity(input).issues, [{ kind: "not-on-any-drawing", circuitId: "C1" }]);
});

test("case differences are different circuits, not merged", () => {
  const input = clean();
  input.drawings[0].references = [ref("C1"), ref("c2")];
  const kinds = checkCircuitIdentity(input).issues.map((issue) => issue.kind);
  assert.deepEqual(kinds, ["unknown-circuit", "not-on-any-drawing"]);
});

test("a drawing that places a circuit on another board is a mismatch", () => {
  const input = clean();
  input.drawings[0].references = [ref("C1", "DB-2"), ref("C2")];
  assert.deepEqual(checkCircuitIdentity(input).issues, [{
    kind: "board-mismatch", documentId: "E-101", circuitId: "C1", registryBoardId: "DB-1", documentBoardId: "DB-2",
  }]);
});

test("duplicate registry ids and duplicate references are reported once each", () => {
  const input = clean();
  input.circuits.push(circuit("C1", "DB-9"));
  input.schedules[0].references.push(ref("C1"));
  const kinds = checkCircuitIdentity(input).issues.map((issue) => issue.kind);
  assert.deepEqual(kinds, ["duplicate-circuit-id", "duplicate-reference"]);
});

test("malformed input is rejected and the input is not mutated", () => {
  assert.throws(() => checkCircuitIdentity({ circuits: [], drawings: [], schedules: [] }));
  assert.throws(() => checkCircuitIdentity({ ...clean(), extra: true }));
  const input = clean();
  const snapshot = JSON.stringify(input);
  checkCircuitIdentity(input);
  assert.equal(JSON.stringify(input), snapshot);
});
