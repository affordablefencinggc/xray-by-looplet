import assert from "node:assert/strict";
import test from "node:test";
import { MAX_SECURITY_COVERAGE_IMPORT_CHARS, MAX_SECURITY_COVERAGE_IMPORT_ROWS, parseSecurityCoverageCsv } from "./securityCoverageImport.ts";

test("security CSV imports only fixed columns and preserves file and line sources", () => {
  const result = parseSecurityCoverageCsv(
    "deviceid,devicetype,area,coverage\nCAM-1,CCTV,Front door,As described in plan\nACC-2,Access reader,North gate,Reader shown on drawing",
    { fileName: "C:\\Plans\\devices.csv", existingSources: [] },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.entries.map((entry) => [entry.deviceId, entry.deviceType, entry.area, entry.coverageDescription, entry.sourceReference]), [
    ["CAM-1", "CCTV", "Front door", "As described in plan", "Imported from devices.csv, line 2"],
    ["ACC-2", "Access reader", "North gate", "Reader shown on drawing", "Imported from devices.csv, line 3"],
  ]);
  assert.match(result.sentence, /not assessed for security effectiveness/);
});

test("unknown credential columns refuse the whole file without returning cell contents", () => {
  const sentinel = "TEST-ONLY-DO-NOT-STORE";
  const result = parseSecurityCoverageCsv(
    `deviceid,devicetype,area,coverage,password\nCAM-1,CCTV,Front door,As described,${sentinel}`,
    { fileName: "devices.csv", existingSources: [] },
  );
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.match(result.problems.join(" "), /password/);
  assert.doesNotMatch(result.problems.join(" "), new RegExp(sentinel));
  assert.equal("entries" in result, false);
});

test("security CSV import is atomic and bounded by row, file, and list limits", () => {
  const header = "deviceid,devicetype,area,coverage";
  const partial = parseSecurityCoverageCsv(`${header}\nCAM-1,CCTV,Entry\nCAM-2,CCTV,Rear,As described`, { fileName: "bad.csv", existingSources: [] });
  assert.equal(partial.ok, false);
  if (!partial.ok) assert.match(partial.problems.join(" "), /Nothing was imported/);

  const tooManyRows = parseSecurityCoverageCsv(`${header}\n${Array.from({ length: MAX_SECURITY_COVERAGE_IMPORT_ROWS + 1 }, (_, index) => `D-${index},CCTV,Area,Description`).join("\n")}`, { fileName: "many.csv", existingSources: [] });
  assert.equal(tooManyRows.ok, false);

  const tooLong = parseSecurityCoverageCsv("x".repeat(MAX_SECURITY_COVERAGE_IMPORT_CHARS + 1), { fileName: "large.csv", existingSources: [] });
  assert.equal(tooLong.ok, false);

  const exceedsListLimit = parseSecurityCoverageCsv(`${header}\nCAM-1,CCTV,Entry,As described\nCAM-2,CCTV,Rear,As described`, { fileName: "full.csv", existingSources: Array.from({ length: 499 }, (_, index) => `Existing ${index}`) });
  assert.equal(exceedsListLimit.ok, false);
});

test("reimporting the same named file and line is refused", () => {
  const source = "Imported from devices.csv, line 2";
  const result = parseSecurityCoverageCsv("deviceid,devicetype,area,coverage\nCAM-1,CCTV,Entry,As described", { fileName: "devices.csv", existingSources: [source] });
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.problems.join(" "), /already in the list/);
});
