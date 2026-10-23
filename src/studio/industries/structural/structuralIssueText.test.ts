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
