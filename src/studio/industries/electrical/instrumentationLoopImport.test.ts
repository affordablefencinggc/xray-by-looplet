import assert from "node:assert/strict";
import test from "node:test";
import { parseInstrumentationTagCsv } from "./instrumentationLoopImport.ts";

test("a fixed tag CSV keeps the source file and physical line for each row", () => {
  const result = parseInstrumentationTagCsv(
    "tag,device,area\nLT-101,Level transmitter,Tank A\nFV-101,Control valve,Tank A",
    { fileName: "synthetic-tags.csv", existingSources: [] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.entries, [
    { tagId: "LT-101", device: "Level transmitter", area: "Tank A", sourceReference: "Imported from synthetic-tags.csv, line 2" },
    { tagId: "FV-101", device: "Control valve", area: "Tank A", sourceReference: "Imported from synthetic-tags.csv, line 3" },
  ]);
  assert.match(result.sentence, /loop and document references remain separate/i);
});

test("an extra or aliased credential column refuses the full import", () => {
  const result = parseInstrumentationTagCsv(
    "tag,device,area,password\nLT-101,Level transmitter,Tank A,synthetic-only",
    { fileName: "synthetic-tags.csv", existingSources: [] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.problems[0], /column.*password.*does not read/i);
    assert.equal("entries" in result, false);
  }
});

test("blank required cells and malformed row widths are named and atomic", () => {
  const result = parseInstrumentationTagCsv(
    "tag,device,area\nLT-101,,Tank A\nFV-101,Control valve",
    { fileName: "synthetic-tags.csv", existingSources: [] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.problems.join("\n"), /Line 2:.*device.*blank/i);
    assert.match(result.problems.join("\n"), /Line 3:.*has 2 fields but the header has 3/i);
    assert.equal("entries" in result, false);
  }
});

test("malformed tag identifiers refuse the full import", () => {
  const result = parseInstrumentationTagCsv(
    "tag,device,area\nLT 101,Level transmitter,Tank A",
    { fileName: "synthetic-tags.csv", existingSources: [] },
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.problems.join(" "), /tag id contains unsupported characters/i);
});

test("reimport and size limits are refused", () => {
  const duplicateSource = parseInstrumentationTagCsv(
    "tag,device,area\nLT-101,Level transmitter,Tank A",
    { fileName: "synthetic-tags.csv", existingSources: ["Imported from synthetic-tags.csv, line 2"] },
  );
  assert.equal(duplicateSource.ok, false);
  if (!duplicateSource.ok) assert.match(duplicateSource.problems.join(" "), /already imported/i);

  const large = parseInstrumentationTagCsv(
    "tag,device,area\n" + "LT-101,Level transmitter,Tank A\n".repeat(101),
    { fileName: "synthetic-tags.csv", existingSources: [] },
  );
  assert.equal(large.ok, false);
  if (!large.ok) assert.match(large.problems.join(" "), /at most 100/i);
});
