import assert from "node:assert/strict";
import test from "node:test";
import {
  checkInstrumentationLoopSchedule,
  previewInstrumentationTagRename,
  renameInstrumentationTag,
} from "./instrumentationLoopSchedule.ts";

const tags = () => [
  { tagId: "LT-101", device: "Level transmitter", area: "Tank A", sourceReference: "Synthetic instrument list, revision A" },
  { tagId: "FV-101", device: "Control valve", area: "Tank A", sourceReference: "Synthetic instrument list, revision A" },
];
const loops = () => [
  { loopId: "L-101", fromTag: "LT-101", toTag: "FV-101", description: "Level control", sourceReference: "Synthetic loop sheet, revision A" },
];
const references = () => [
  { tagId: "LT-101", documentId: "PID-SYN-01", revision: "A", lineNumber: "12", lineText: "LT-101 starts the level loop; LT-101X is a different tag.", sourceReference: "Synthetic P&ID, revision A, line 12" },
  { tagId: "LT-101", documentId: "IO-SYN-02", revision: "B", lineNumber: "7", lineText: "Alarm from LT-101.", sourceReference: "Synthetic I/O list, revision B, line 7" },
  { tagId: "FV-101", documentId: "PID-SYN-01", revision: "A", lineNumber: "13", lineText: "Output to FV-101.", sourceReference: "Synthetic P&ID, revision A, line 13" },
];
const schedule = () => ({ tags: tags(), loops: loops(), documentReferences: references() });

test("supplied sourced tags, loops and references compare as an unverified draft", () => {
  const result = checkInstrumentationLoopSchedule(schedule());
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.comparisonAvailable, true);
  assert.equal(result.consistent, true);
  assert.equal(result.tags.length, 2);
  assert.equal(result.loops.length, 1);
  assert.equal(result.documentReferences.length, 3);
  assert.deepEqual(result.issues, []);
});

test("duplicate tags and loops, unresolved endpoints, missing sources and line tokens are reported", () => {
  const input = schedule();
  input.tags.push({ ...input.tags[0], sourceReference: "Synthetic second tag row" });
  input.loops.push({ ...input.loops[0], fromTag: "UNKNOWN-1", sourceReference: "" });
  input.documentReferences.push({ ...input.documentReferences[0], sourceReference: "Synthetic duplicate document row" });
  input.documentReferences.push({ ...input.documentReferences[0], tagId: "UNKNOWN-2", lineText: "No linked tag here.", sourceReference: "" });
  const result = checkInstrumentationLoopSchedule(input);
  assert.deepEqual([...new Set(result.issues.map((issue) => issue.kind))].sort(), [
    "duplicate-instrumentation-document-line",
    "duplicate-instrumentation-loop",
    "duplicate-instrumentation-tag",
    "instrumentation-document-line-missing-tag",
    "missing-instrumentation-document-source",
    "missing-instrumentation-loop-source",
    "unresolved-instrumentation-document-tag",
    "unresolved-instrumentation-loop-tag",
  ].sort());
});

test("blank rows are skipped while incomplete sourced rows remain visible", () => {
  const result = checkInstrumentationLoopSchedule({
    tags: [{ tagId: "", device: "", area: "", sourceReference: "" }, { tagId: "PT-201", device: "", area: "Pump room", sourceReference: "Synthetic list" }],
    loops: [],
    documentReferences: [],
  });
  assert.equal(result.tags.length, 1);
  assert.equal(result.comparisonAvailable, false);
  assert.equal(result.issues[0].kind, "incomplete-instrumentation-tag");
  assert.deepEqual(result.issues[0].missingFields, ["device"]);
});

test("a tag rename previews every matching document line and updates owned loop and reference rows", () => {
  const input = schedule();
  const preview = previewInstrumentationTagRename(input, "LT-101", "LT-101A");
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.deepEqual(preview.affectedLines.map((line) => [line.documentId, line.revision, line.lineNumber, line.before, line.after]), [
    ["IO-SYN-02", "B", "7", "Alarm from LT-101.", "Alarm from LT-101A."],
    ["PID-SYN-01", "A", "12", "LT-101 starts the level loop; LT-101X is a different tag.", "LT-101A starts the level loop; LT-101X is a different tag."],
  ]);

  const renamed = renameInstrumentationTag(input, "LT-101", "LT-101A");
  assert.equal(renamed.ok, true);
  if (!renamed.ok) return;
  assert.equal(renamed.value.tags[0].tagId, "LT-101A");
  assert.equal(renamed.value.loops[0].fromTag, "LT-101A");
  assert.equal(renamed.value.documentReferences[0].tagId, "LT-101A");
  assert.equal(renamed.value.documentReferences[0].lineText, "LT-101A starts the level loop; LT-101X is a different tag.");
  assert.equal(renamed.value.documentReferences[1].lineText, "Alarm from LT-101A.");
  assert.equal(input.tags[0].tagId, "LT-101");
  assert.equal(input.documentReferences[0].lineText, "LT-101 starts the level loop; LT-101X is a different tag.");
});

test("tag rename includes a line that mentions the tag even when its row is linked to another tag", () => {
  const input = schedule();
  input.documentReferences.push({
    ...input.documentReferences[2],
    documentId: "PID-SYN-03",
    lineNumber: "20",
    lineText: "FV-101 accepts the signal from LT-101.",
    sourceReference: "Synthetic P&ID, revision A, line 20",
  });
  const preview = previewInstrumentationTagRename(input, "LT-101", "LT-101A");
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.ok(preview.affectedLines.some((line) => line.documentId === "PID-SYN-03" && line.after === "FV-101 accepts the signal from LT-101A."));
  const renamed = renameInstrumentationTag(input, "LT-101", "LT-101A");
  assert.equal(renamed.ok, true);
  if (!renamed.ok) return;
  assert.equal(renamed.value.documentReferences[3].tagId, "FV-101");
  assert.equal(renamed.value.documentReferences[3].lineText, "FV-101 accepts the signal from LT-101A.");
});

test("one document line may cite multiple distinct tags without appearing as a duplicate line", () => {
  const input = schedule();
  const sharedLine = "LT-101 controls FV-101 on the same supplied line.";
  input.documentReferences[0].lineText = sharedLine;
  input.documentReferences.push({
    ...input.documentReferences[2],
    lineNumber: "12",
    lineText: sharedLine,
    sourceReference: "Synthetic P&ID, revision A, line 12",
  });
  const result = checkInstrumentationLoopSchedule(input);
  assert.equal(result.consistent, true);
  assert.equal(result.issues.some((issue) => issue.kind === "duplicate-instrumentation-document-line"), false);
  const preview = previewInstrumentationTagRename(input, "LT-101", "LT-101A");
  assert.equal(preview.ok, true);
  if (preview.ok) assert.equal(preview.affectedLines.filter((line) => line.documentId === "PID-SYN-01" && line.lineNumber === "12").length, 1);
});

test("a rename refuses an existing or ambiguous id without changing any record", () => {
  const collision = schedule();
  const collisionResult = renameInstrumentationTag(collision, "LT-101", "FV-101");
  assert.equal(collisionResult.ok, false);
  if (collisionResult.ok) return;
  assert.match(collisionResult.error, /already exists/i);
  assert.equal(collision.tags[0].tagId, "LT-101");
  assert.equal(collision.loops[0].fromTag, "LT-101");

  const ambiguous = schedule();
  ambiguous.tags.push({ ...ambiguous.tags[0], sourceReference: "Synthetic duplicate source" });
  const ambiguousResult = renameInstrumentationTag(ambiguous, "LT-101", "LT-101A");
  assert.equal(ambiguousResult.ok, false);
  if (ambiguousResult.ok) return;
  assert.match(ambiguousResult.error, /more than once/i);
  assert.equal(ambiguous.tags[0].tagId, "LT-101");
});

test("unknown tags and invalid identifiers are refused", () => {
  const unknown = renameInstrumentationTag(schedule(), "UNKNOWN-1", "UNKNOWN-2");
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.match(unknown.error, /not listed/i);
  assert.throws(() => checkInstrumentationLoopSchedule({ ...schedule(), extra: true }));
  assert.throws(() => checkInstrumentationLoopSchedule({ tags: [{ ...tags()[0], tagId: "bad tag id" }], loops: [], documentReferences: [] }));
});
