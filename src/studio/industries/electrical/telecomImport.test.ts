import assert from "node:assert/strict";
import test from "node:test";
import { MAX_TELECOM_IMPORT_CHARS, MAX_TELECOM_IMPORT_ROWS, parseTelecomCsv } from "./telecomImport.ts";

const counts = { ports: 0, fibres: 0, splices: 0 };
const header = "recordType,recordId,deviceId,fromPortId,toPortId,fibreId,lengthKm";

test("imports typed port, fibre and splice rows with their physical source lines", () => {
  const result = parseTelecomCsv([
    header,
    "port,P-01,SW-1,,,,",
    "fibre,F-01,,P-01,P-02,,2.25",
    "splice,S-01,,,,F-01,",
  ].join("\r\n"), { fileName: "cabinet.csv", existingSources: [], existingCounts: counts });
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) return;
  assert.deepEqual(result.ports, [{ portId: "P-01", deviceId: "SW-1", sourceReference: "Imported from cabinet.csv, line 2" }]);
  assert.deepEqual(result.fibres, [{
    fibreId: "F-01", fromPortId: "P-01", toPortId: "P-02",
    lengthKm: { value: "2.25", sourceReference: "Imported from cabinet.csv, line 3" },
    sourceReference: "Imported from cabinet.csv, line 3",
  }]);
  assert.deepEqual(result.splices, [{ spliceId: "S-01", fibreId: "F-01", sourceReference: "Imported from cabinet.csv, line 4" }]);
});

test("semantic blanks remain visible for the schedule check while malformed rows refuse the full import", () => {
  const incomplete = parseTelecomCsv(`${header}\nfibre,F-blank,,,,,`, { fileName: "partial.csv", existingSources: [], existingCounts: counts });
  assert.equal(incomplete.ok, true, JSON.stringify(incomplete));
  if (incomplete.ok) assert.equal(incomplete.fibres[0].lengthKm.sourceReference, "Imported from partial.csv, line 2");
  const invalid = parseTelecomCsv(`${header}\nport,P-01,SW-1,,,,\nwrong,R-1,,,,,`, { fileName: "mixed.csv", existingSources: [], existingCounts: counts });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.ok(invalid.problems.some((problem) => problem.includes("recordType must")));
    assert.ok(invalid.problems.some((problem) => problem.includes("Nothing was imported")));
  }
});

test("unknown columns, malformed rows and duplicate imports are refused atomically", () => {
  const unknown = parseTelecomCsv(`${header},vendorRule\nport,P,SW,,,,,SPECIAL`, { fileName: "one.csv", existingSources: [], existingCounts: counts });
  assert.equal(unknown.ok, false);
  const wrongWidth = parseTelecomCsv(`${header}\nport,P,SW`, { fileName: "two.csv", existingSources: [], existingCounts: counts });
  assert.equal(wrongWidth.ok, false);
  const duplicate = parseTelecomCsv(`${header}\nport,P,SW,,,,`, { fileName: "one.csv", existingSources: ["Imported from one.csv, line 2"], existingCounts: counts });
  assert.equal(duplicate.ok, false);
});

test("the batch, file and per-kind list limits are enforced", () => {
  const rows = Array.from({ length: MAX_TELECOM_IMPORT_ROWS + 1 }, (_, index) => `port,P-${index},SW,,,,`).join("\n");
  assert.equal(parseTelecomCsv(`${header}\n${rows}`, { fileName: "many.csv", existingSources: [], existingCounts: counts }).ok, false);
  assert.equal(parseTelecomCsv("x".repeat(MAX_TELECOM_IMPORT_CHARS + 1), { fileName: "large.csv", existingSources: [], existingCounts: counts }).ok, false);
  assert.equal(parseTelecomCsv(`${header}\nport,P-501,SW,,,,`, {
    fileName: "full.csv", existingSources: [], existingCounts: { ports: 500, fibres: 0, splices: 0 },
  }).ok, false);
});
