import assert from "node:assert/strict";
import test from "node:test";
import { MAX_CONTROLS_IO_IMPORT_CHARS, MAX_CONTROLS_IO_IMPORT_ROWS, parseControlsIoCsv } from "./controlsIoImport.ts";

const name = "SYNTHETIC TEST TABLE - not a standard, controls-io.csv";
const options = (over: { fileName?: string; existingSources?: string[] } = {}) => ({ fileName: name, existingSources: [], ...over });
const GOOD = ["tag,device,terminal,channel", "DI-101,PLC-SYN-1,TB-SYN-1,DI-SYN-01", ",PLC-SYN-1,TB-SYN-1,DI-SYN-02"].join("\n");
const problems = (csv: string, over = {}) => { const result = parseControlsIoCsv(csv, options(over)); assert.equal(result.ok, false); return result.ok ? [] : result.problems; };

test("a complete CSV batch keeps its filename and source line, including an intentionally unmapped channel", () => {
  const result = parseControlsIoCsv(GOOD, options());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.entries[0], { tag: "DI-101", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "DI-SYN-01", sourceReference: "Imported from " + name + ", line 2" });
  assert.equal(result.entries[1].tag, "");
  assert.equal(result.entries[1].sourceReference, "Imported from " + name + ", line 3");
  assert.match(result.sentence, /unmapped and incomplete rows stay visible/);
});

test("the fixed header has no aliases and malformed structure refuses the whole file", () => {
  assert.match(problems("tag,device,terminal,io\nDI-1,PLC-1,TB-1,DI-1").join(" "), /the header has no "channel" column/);
  assert.match(problems("tag,device,terminal,io\nDI-1,PLC-1,TB-1,DI-1").join(" "), /which this import does not read/);
  assert.match(problems("tag,device,terminal,channel\nDI-1,PLC-1,TB-1").join(" "), /row has 3 fields but the header has 4/);
  assert.match(problems("tag,device,terminal,channel\nDI-1,\"PLC-1,TB-1,DI-1").join(" "), /quoted field is never closed/);
});

test("a source file cannot be imported twice and size and row bounds are named", () => {
  const first = parseControlsIoCsv(GOOD, options());
  const existingSources = first.ok ? first.entries.map((row) => row.sourceReference) : [];
  assert.match(problems(GOOD, { existingSources })[0], /already in the list, so this file looks already imported/);
  assert.match(problems("tag,device,terminal,channel\n" + "X".repeat(MAX_CONTROLS_IO_IMPORT_CHARS))[0], /larger than/);
  const tooManyRows = ["tag,device,terminal,channel", ...Array.from({ length: MAX_CONTROLS_IO_IMPORT_ROWS + 1 }, (_, i) => `T${i},PLC,TB,C${i}`)].join("\n");
  assert.match(problems(tooManyRows)[0], /one import holds at most/);
  assert.match(problems(GOOD, { existingSources: Array.from({ length: 500 }, (_, i) => `Imported from old.csv, line ${i + 1}`) })[0], /This would make 502 controls I\/O rows, and the list holds at most 500/);
});
