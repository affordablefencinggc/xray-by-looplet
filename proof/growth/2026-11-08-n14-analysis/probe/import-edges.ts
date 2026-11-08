// N-14 analysis (2026-11-08), probe 3: what the test result CSV import (parseTestResultCsv, behind the "Import test results" box) accepts, refuses and says, for the cells an electrician's
// spreadsheet or a tester's export actually produces: date spellings, value spellings, a missing or blank tester, blank circuit, test, unit or instrument, a byte-order mark, semicolons, a repeated
// file and the size limits. Each line is one CSV through the application's own function; "kept" shows what the importer would put in the worksheet, "refused" shows its sentence. Nothing is guessed here.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n14-analysis/probe/import-edges.ts      writes import-edges.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseTestResultCsv } from "../../../../src/studio/industries/electrical/testResultImport.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const BACKSLASH = String.fromCharCode(92);
const ascii = (s: string) => Array.from(s).map((ch) => (ch.charCodeAt(0) > 126 || ch.charCodeAt(0) < 32 ? `${BACKSLASH}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}` : ch)).join("");
const HEADER = "circuit,test,value,unit,date,instrument id,tested by";
function row(cells: Partial<Record<"circuit" | "test" | "value" | "unit" | "date" | "ins" | "by", string>>): string {
  return [cells.circuit ?? "C1", cells.test ?? "insulation resistance", cells.value ?? "2.5", cells.unit ?? "MOhm", cells.date ?? "2026-10-01", cells.ins ?? "INS-1", cells.by ?? "Synthetic Tester"].join(",");
}
function show(label: string, csv: string, opts: { testedBy?: string; existing?: string[] } = {}) {
  const r = parseTestResultCsv(csv, { fileName: "synthetic-tests.csv", testedBy: opts.testedBy ?? "", existingResultIds: opts.existing ?? [] });
  if (r.ok) {
    const x = r.rows[0]!;
    say(`  ${ascii(label).padEnd(46)} KEPT    value "${ascii(x.measured)}", unit "${ascii(x.unit)}", date "${x.testedOn}", tester "${ascii(x.testedBy)}", id "${x.resultId}"`);
  } else say(`  ${ascii(label).padEnd(46)} REFUSED ${ascii(r.problems[0]!)}`);
}

say("N-14 probe 3: the test result CSV import on the cells a spreadsheet or a tester export produces (all or nothing, one sentence per bad line)");
say("Header used unless stated: " + HEADER);
say(); say("A. the date cell");
for (const d of ["2026-10-01", "2028-02-29", "2026-02-29", "2026-02-30", "2026-13-01", "2026-2-3", "03/02/2026", "3 Oct 2026", "20261001", "2026-10-01 ", "2026-10-01T09:30", ""]) show(`date ${JSON.stringify(d)}`, [HEADER, row({ date: d })].join("\n"));
say(); say("B. the value cell");
for (const v of ["2.5", ".5", "5.", "0", "2,5", "1,000", "1e3", "-1", "+2", "Unknown", "N/A", ">200", "200+", "2.5 MOhm", "OL", ""]) show(`value ${JSON.stringify(v)}`, [HEADER, row({ value: v })].join("\n"));
say(); say("C. the other cells");
show("circuit blank", [HEADER, row({ circuit: "" })].join("\n"));
show("test blank", [HEADER, row({ test: "" })].join("\n"));
show("unit blank", [HEADER, row({ unit: "" })].join("\n"));
show("instrument id blank", [HEADER, row({ ins: "" })].join("\n"));
show("unit written with a Greek capital omega: M(omega)", [HEADER, row({ unit: "M" + String.fromCharCode(0x03a9) })].join("\n"));
show("circuit written c1 (lower case)", [HEADER, row({ circuit: "c1" })].join("\n"));
show("circuit with a trailing zero-width space", [HEADER, row({ circuit: "C1" + String.fromCharCode(0x200b) })].join("\n"));
say(); say("D. the tester");
show("tested by column present and filled", [HEADER, row({})].join("\n"));
show("tested by column present and blank", [HEADER, row({ by: "" })].join("\n"));
show("no tested by column, no name typed in the box", ["circuit,test,value,unit,date,instrument id", "C1,insulation resistance,2.5,MOhm,2026-10-01,INS-1"].join("\n"));
show("no tested by column, a name typed in the box", ["circuit,test,value,unit,date,instrument id", "C1,insulation resistance,2.5,MOhm,2026-10-01,INS-1"].join("\n"), { testedBy: "Box Tester" });
say(); say("E. the file and the header");
show("with a byte-order mark", String.fromCharCode(0xfeff) + [HEADER, row({})].join("\n"));
show("CRLF line ends", [HEADER, row({})].join("\r\n"));
show("header in capitals", [HEADER.toUpperCase(), row({})].join("\n"));
show("semicolon separated", [HEADER.replace(/,/g, ";"), row({}).replace(/,/g, ";")].join("\n"));
show("header 'Instrument' instead of 'instrument id'", [HEADER.replace("instrument id", "instrument"), row({})].join("\n"));
show("an extra column 'notes'", [HEADER + ",notes", row({}) + ",all good"].join("\n"));
show("a title line above the header", ["Test results for DB-1", HEADER, row({})].join("\n"));
show("the same file imported twice", [HEADER, row({})].join("\n"), { existing: ["synthetic-tests:line 2"] });
{
  const many = [HEADER, ...Array.from({ length: 2001 }, () => row({}))].join("\n");
  const r = parseTestResultCsv(many, { fileName: "synthetic-tests.csv", testedBy: "", existingResultIds: [] });
  say(`  ${"2001 rows".padEnd(46)} ${r.ok ? "KEPT " + r.rows.length : "REFUSED " + ascii(r.problems[0]!)}`);
  const ok = [HEADER, ...Array.from({ length: 2000 }, () => row({}))].join("\n");
  const r2 = parseTestResultCsv(ok, { fileName: "synthetic-tests.csv", testedBy: "", existingResultIds: [] });
  say(`  ${"2000 rows".padEnd(46)} ${r2.ok ? "KEPT " + r2.rows.length : "REFUSED " + ascii(r2.problems[0]!)}`);
}
writeFileSync(join(here, "import-edges.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
