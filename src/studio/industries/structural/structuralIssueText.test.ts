import assert from "node:assert/strict";
import test from "node:test";
import { structuralIssueSentence } from "./structuralIssueText.ts";

test("each known structural issue reads as one plain sentence", () => {
  assert.equal(structuralIssueSentence({ kind: "duplicate-section-id", sectionId: "UC" }), "Section UC is listed more than once. Only the first entry is used.");
  assert.equal(structuralIssueSentence({ kind: "duplicate-member-id", memberId: "M1" }), "Member M1 is listed more than once. Only the first entry is counted.");
  assert.equal(structuralIssueSentence({ kind: "member-uses-unknown-section", memberId: "M2", sectionId: "ZZ" }), "Member M2 uses section ZZ, which is not in the list of sections.");
});

test("an issue this does not know is still shown by its kind and fields, never hidden or blank", () => {
  assert.equal(structuralIssueSentence({ kind: "something-new", memberId: "M7", value: 3 }), "something-new (memberId: M7, value: 3)");
  assert.equal(structuralIssueSentence({ kind: "something-bare" }), "something-bare");
});

test("no known sentence contains raw JSON or the issue kind", () => {
  for (const kind of ["duplicate-section-id", "duplicate-member-id", "member-uses-unknown-section"]) {
    const text = structuralIssueSentence({ kind, sectionId: "UC", memberId: "M1" });
    assert.ok(!text.includes(kind) && !text.includes("{"), `${kind}: ${text}`);
  }
});

test("each load combination and bar issue reads as one plain sentence", () => {
  assert.equal(structuralIssueSentence({ kind: "duplicate-case-id", caseId: "DL" }), "Load case DL is listed more than once. Only the first entry is used.");
  assert.equal(structuralIssueSentence({ kind: "duplicate-combination-id", combinationId: "C1" }), "Combination C1 is listed more than once. Only the first entry is used.");
  assert.equal(structuralIssueSentence({ kind: "combination-names-unknown-case", combinationId: "C1", caseId: "ZZ" }), "Combination C1 names load case ZZ, which is not in the list of load cases. Its total is Unknown.");
  assert.equal(structuralIssueSentence({ kind: "case-listed-twice-in-combination", combinationId: "C1", caseId: "DL" }), "Combination C1 lists load case DL more than once. Its total is Unknown.");
  assert.equal(structuralIssueSentence({ kind: "combination-mixes-units", combinationId: "C1", units: ["kN", "kPa"] }), "Combination C1 mixes units (kN, kPa). Its total is Unknown.");
  assert.equal(structuralIssueSentence({ kind: "case-used-by-no-combination", caseId: "LL" }), "Load case LL is not used by any combination.");
  assert.equal(structuralIssueSentence({ kind: "duplicate-bar-mark", mark: "B1" }), "Bar mark B1 is listed more than once. Only the first entry is counted.");
  assert.equal(structuralIssueSentence({ kind: "duplicate-library-diameter", diameterMm: 12 }), "Bar size 12 mm is listed more than once. Only the first entry is used.");
  assert.equal(structuralIssueSentence({ kind: "diameter-not-in-library", mark: "B3", diameterMm: 16 }), "Bar B3 is 16 mm, which has no mass per metre in the bar sizes list. Its length is totalled and its mass is Unknown.");
});

test("each model connectivity issue reads as one plain sentence", () => {
  assert.equal(structuralIssueSentence({ kind: "duplicate-node-id", nodeId: "A" }), "Node A is listed more than once. Only the first entry is used.");
  assert.equal(structuralIssueSentence({ kind: "member-has-unknown-node", memberId: "M1", nodeId: "ZZ" }), "Model member M1 names node ZZ, which is not in the list of nodes. It is left out.");
  assert.equal(structuralIssueSentence({ kind: "zero-length-member", memberId: "M1" }), "Model member M1 has zero length: both ends are at the same position. It is left out.");
  assert.equal(structuralIssueSentence({ kind: "coincident-nodes", nodeIds: ["A", "B"] }), "Nodes A, B are at the same position.");
  assert.equal(structuralIssueSentence({ kind: "node-with-no-member", nodeId: "C" }), "Node C is not used by any member.");
  assert.equal(structuralIssueSentence({ kind: "disconnected-model", components: [["A", "B"], ["D", "E"]] }), "The model is in 2 separate parts that are not connected to each other: A B | D E.");
});
