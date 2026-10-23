import assert from "node:assert/strict";
import test from "node:test";
import { constructionIssueSentence } from "./constructionIssueText.ts";

test("each RFI issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-rfi-id", rfiId: "RFI-1" }), "RFI RFI-1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "unknown-drawing", rfiId: "RFI-2", drawingId: "Z-9" }), "RFI RFI-2 is about drawing Z-9, which is not in the list of current drawings.");
  assert.equal(constructionIssueSentence({ kind: "superseded-revision", rfiId: "RFI-1", drawingId: "A-101", askedRevision: "B", currentRevision: "C" }), "RFI RFI-1 was asked on drawing A-101 revision B, but the current revision is C.");
  assert.equal(constructionIssueSentence({ kind: "answered-before-raised", rfiId: "RFI-3" }), "RFI RFI-3 is dated as answered before it was raised.");
  assert.equal(constructionIssueSentence({ kind: "closed-before-answered", rfiId: "RFI-4" }), "RFI RFI-4 is dated as closed before it was answered.");
  assert.equal(constructionIssueSentence({ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-10", daysOverdue: 10 }), "RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-19", daysOverdue: 1 }), "RFI RFI-1 was due on 2026-10-19 and is still open, 1 day overdue.");
});

test("an issue this does not know is still shown by its kind and fields, never hidden or blank", () => {
  assert.equal(constructionIssueSentence({ kind: "something-new", rfiId: "R9", value: 3 }), "something-new (rfiId: R9, value: 3)");
  assert.equal(constructionIssueSentence({ kind: "something-bare" }), "something-bare");
});

test("no known sentence contains raw JSON or the issue kind", () => {
  for (const kind of ["duplicate-rfi-id", "unknown-drawing", "superseded-revision", "answered-before-raised", "closed-before-answered"]) {
    const text = constructionIssueSentence({ kind, rfiId: "R1", drawingId: "A", askedRevision: "B", currentRevision: "C", dueOn: "2026-10-01", daysOverdue: 2 });
    assert.ok(!text.includes(kind) && !text.includes("{"), `${kind}: ${text}`);
  }
});
