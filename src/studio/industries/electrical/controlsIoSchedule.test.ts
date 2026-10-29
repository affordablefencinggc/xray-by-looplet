import assert from "node:assert/strict";
import test from "node:test";
import { checkControlsIoSchedule } from "./controlsIoSchedule.ts";

const source = "SYNTHETIC TEST TABLE - not a standard, revision A";
const entry = (patch: Record<string, string> = {}) => ({
  tag: "AI-101", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "AI-SYN-01", sourceReference: source, ...patch,
});

test("a sourced tag mapping stays intact and is marked as an unverified draft", () => {
  const result = checkControlsIoSchedule({ entries: [entry()] });
  assert.equal(result.consistent, true);
  assert.equal(result.entries[0].tag, "AI-101");
  assert.equal(result.entries[0].device, "PLC-SYN-1");
  assert.equal(result.entries[0].terminal, "TB-SYN-1");
  assert.equal(result.entries[0].channel, "AI-SYN-01");
  assert.equal(result.entries[0].sourceReference, source);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("a repeated tag is reported even when it points at different device details", () => {
  const result = checkControlsIoSchedule({ entries: [entry(), entry({ device: "PLC-SYN-2", channel: "AI-SYN-08", sourceReference: source + ", row 3" })] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-control-tag"]);
  assert.deepEqual(result.issues[0], { kind: "duplicate-control-tag", tag: "AI-101", sourceReferences: [source, source + ", row 3"] });
});

test("a device channel cannot be assigned to two rows", () => {
  const result = checkControlsIoSchedule({ entries: [entry(), entry({ tag: "AI-102", terminal: "TB-SYN-2", sourceReference: source + ", row 3" })] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-control-channel"]);
  assert.deepEqual(result.issues[0], { kind: "duplicate-control-channel", device: "PLC-SYN-1", channel: "AI-SYN-01", tags: ["AI-101", "AI-102"], sourceReferences: [source, source + ", row 3"] });
});

test("a device terminal cannot be reused across tags or channels", () => {
  const result = checkControlsIoSchedule({ entries: [entry(), entry({ tag: "AI-102", channel: "AI-SYN-02", sourceReference: source + ", row 3" })] });
  assert.equal(result.consistent, false);
  assert.deepEqual(result.issues, [{
    kind: "duplicate-control-terminal",
    device: "PLC-SYN-1",
    terminal: "TB-SYN-1",
    tags: ["AI-101", "AI-102"],
    channels: ["AI-SYN-01", "AI-SYN-02"],
    sourceReferences: [source, source + ", row 3"],
  }]);
});

test("the same terminal identifier on a different device is not a reuse", () => {
  const result = checkControlsIoSchedule({ entries: [entry(), entry({ tag: "AI-102", device: "PLC-SYN-2", channel: "AI-SYN-02", sourceReference: source + ", row 3" })] });
  assert.equal(result.consistent, true);
  assert.deepEqual(result.issues, []);
});

test("a channel row without a tag is a visible unmapped channel", () => {
  const result = checkControlsIoSchedule({ entries: [entry({ tag: "" })] });
  assert.deepEqual(result.issues, [{ kind: "unmapped-control-channel", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "AI-SYN-01", sourceReference: source }]);
});

test("missing mapping fields are reported instead of guessed", () => {
  const incompleteTag = checkControlsIoSchedule({ entries: [entry({ terminal: "" })] });
  assert.deepEqual(incompleteTag.issues[0], { kind: "incomplete-control-tag-mapping", tag: "AI-101", missingFields: ["terminal"], sourceReference: source });
  const incompleteChannel = checkControlsIoSchedule({ entries: [entry({ tag: "", device: "", terminal: "", channel: "AI-SYN-01" })] });
  assert.deepEqual(incompleteChannel.issues[0], { kind: "incomplete-control-channel", device: "", terminal: "", channel: "AI-SYN-01", missingFields: ["device", "terminal"], sourceReference: source });
});

test("a nonblank row needs a source, an empty draft row is ignored, and identifiers are compared as entered", () => {
  const result = checkControlsIoSchedule({ entries: [entry({ sourceReference: "" }), entry({ tag: "ai-101", channel: "AI-SYN-02" }), entry({ tag: "", device: "", terminal: "", channel: "", sourceReference: "" })] });
  assert.equal(result.issues.some((issue) => issue.kind === "missing-control-source"), true);
  assert.equal(result.issues.some((issue) => issue.kind === "duplicate-control-tag"), false);
  assert.equal(result.entries.length, 2);
  assert.throws(() => checkControlsIoSchedule({ entries: [entry({ extra: "not allowed" })] }));
});
