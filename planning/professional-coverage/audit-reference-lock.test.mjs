import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuditReferenceLock,
  normalizeAuditReferenceText,
  verifyAuditReferenceLock,
} from "./audit-reference-lock.mjs";

const references = [
  { id: "E01", section: "Priority", item: 1 },
  { id: "E02", section: "Priority", item: 2 },
  { id: "S1-G01", section: "Stage gaps", item: 1 },
  { id: "S1-G02", section: "Stage gaps", item: 2 },
];

const anchors = {
  Priority: { heading: "Priority", headingLevel: 2 },
  "Stage gaps": { heading: "Stage 1", headingLevel: 2, subheading: "Gaps", subheadingLevel: 3 },
};

const source = [
  "# Audit",
  "## Priority",
  "1. **Calibration:** keep source-backed scale.",
  "2. Keep source identity for edits.",
  "## Stage 1",
  "### Gaps",
  "- Use an explicit relationship between files.",
  "- Keep missing evidence visible.",
  "### Acceptance",
  "- Not part of the locked gap section.",
].join("\n");

test("normalization stabilizes line endings and Unicode composition without stripping wording", () => {
  assert.equal(normalizeAuditReferenceText("  e\u0301\r\n  source   link  "), "é source link");
});

test("the lock records anchor, position, and hashes without copying audit text", () => {
  const lock = buildAuditReferenceLock(source, references, anchors);
  assert.equal(lock.referenceCount, 4);
  assert.deepEqual(lock.references[0], {
    id: "E01",
    anchor: { heading: "Priority" },
    item: 1,
    sha256: lock.references[0].sha256,
  });
  assert.match(lock.references[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(lock).includes("Calibration"), false);
  assert.equal(JSON.stringify(lock).includes("explicit relationship"), false);
});

test("an unchanged audit verifies despite CRLF and harmless spacing differences", () => {
  const lock = buildAuditReferenceLock(source, references, anchors);
  const equivalent = source
    .replace(/\n/g, "\r\n")
    .replace("Keep source identity for edits.", "  Keep   source identity for edits.  ");
  assert.deepEqual(verifyAuditReferenceLock(equivalent, lock, references, anchors), {
    ok: true,
    checked: 4,
    mismatched: [],
    error: null,
  });
});

test("edited or reordered acceptance text fails at the affected positions", () => {
  const lock = buildAuditReferenceLock(source, references, anchors);
  const edited = source.replace("Keep missing evidence visible.", "Hide missing evidence.");
  assert.deepEqual(verifyAuditReferenceLock(edited, lock, references, anchors).mismatched, ["S1-G02"]);

  const reordered = source.replace(
    "1. **Calibration:** keep source-backed scale.\n2. Keep source identity for edits.",
    "1. Keep source identity for edits.\n2. **Calibration:** keep source-backed scale.",
  );
  assert.deepEqual(verifyAuditReferenceLock(reordered, lock, references, anchors).mismatched, ["E01", "E02"]);
});

test("missing anchors and changed reference ordering fail closed", () => {
  const lock = buildAuditReferenceLock(source, references, anchors);
  const wrongOrder = [...references].reverse();
  assert.equal(verifyAuditReferenceLock(source, lock, wrongOrder, anchors).error, "Audit reference order or identifiers changed");
  assert.match(verifyAuditReferenceLock(source, lock, references, {}).error, /Missing audit anchor mapping/);
});

test("incomplete or duplicated item positions fail closed", () => {
  const invalidPositions = [
    { id: "E01", section: "Priority", item: 1 },
    { id: "E02", section: "Priority", item: 1 },
  ];
  assert.throws(
    () => buildAuditReferenceLock(source, invalidPositions, anchors),
    /positions are incomplete or duplicated/,
  );
});
