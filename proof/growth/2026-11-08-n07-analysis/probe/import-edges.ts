// N-07 analysis (2026-11-08), probe 3: what the load and way CSV import (parseLoadScheduleCsv, the importer the panel's "Import circuit loads" box calls) accepts, refuses and says,
// for the cells an electrician's spreadsheet actually produces: phase spellings, way numbers, load figures, partly filled equipment columns, a byte-order mark, semicolons, another
// header spelling, and a repeated file. Each line is one CSV through the application's own function; "kept" shows what the importer would put in the worksheet (circuit phase, way phase,
// way number as text, load text), "refused" shows its sentence. Nothing is guessed by this probe.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n07-analysis/probe/import-edges.ts      writes import-edges.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseLoadScheduleCsv } from "../../../../src/studio/industries/electrical/loadScheduleImport.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const BACKSLASH = String.fromCharCode(92);
const ascii = (s: string) => Array.from(s).map((ch) => (ch.charCodeAt(0) > 126 || ch.charCodeAt(0) < 32 ? `${BACKSLASH}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}` : ch)).join("");
const FULL = "circuit,board,way,load kw,circuit phase,way phase,device,rating a,rating source,revision";
function run(csv: string, name = "synthetic.csv", existing: string[] = []) {
  return parseLoadScheduleCsv(csv, { fileName: name, existingLoadSources: existing, existingAssignmentCount: 0 });
}
function row(cells: Partial<Record<"circuit" | "board" | "way" | "kw" | "cp" | "wp" | "dev" | "rate" | "src" | "rev", string>>): string {
  return [cells.circuit ?? "C1", cells.board ?? "DB-1", cells.way ?? "3", cells.kw ?? "6", cells.cp ?? "", cells.wp ?? "", cells.dev ?? "", cells.rate ?? "", cells.src ?? "", cells.rev ?? ""].join(",");
}
function show(label: string, csv: string, existing: string[] = []) {
  const r = run(csv, "synthetic.csv", existing);
  if (r.ok) {
    const l = r.loads[0]!, w = r.ways[0]!;
    say(`  ${ascii(label).padEnd(44)} KEPT   circuit phase "${l.phase}", way phase "${w.phase}", way "${ascii(w.wayNumber)}", load "${ascii(l.connectedKw.value)}"${w.deviceId ? `, device "${w.deviceId}"` : ""}${w.equipmentRatingA ? `, rating "${w.equipmentRatingA.value}"` : ""}`);
  } else {
    say(`  ${ascii(label).padEnd(44)} REFUSED ${ascii(r.problems[0]!)}`);
  }
}

say("N-07 probe 3: the load and way CSV import on the cells a spreadsheet produces (the importer is all or nothing, one sentence per bad line)");
say("Header used unless stated: " + FULL);

say(); say("A. the circuit phase cell (way phase left blank)");
for (const p of ["L1", "l1", " L1 ", "L 1", "L-1", "1", "R", "red", "3-phase", "3-Phase", "3-PHASE", "3 phase", "3PH", "three phase", "not stated", "Not Stated", ""]) show(`circuit phase ${JSON.stringify(p)}`, [FULL, row({ cp: p })].join("\n"));
say(); say("B. the way phase cell (circuit phase blank)");
for (const p of ["L1", "l2", "L3", "3-phase", "N", "L1+L2", "L12"]) show(`way phase ${JSON.stringify(p)}`, [FULL, row({ wp: p })].join("\n"));
say(); say("C. the way number cell");
for (const w of ["3", "03", "3.0", "3e0", "+3", "-3", "0", " 3 ", "3,0", "1000", "99999999999999999999", String.fromCharCode(0x0663), String.fromCharCode(0xff13), "three", ""]) show(`way ${JSON.stringify(w)}`, [FULL, row({ way: w })].join("\n"));
say(); say("D. the load cell");
for (const k of ["6", "6.5", "6,5", "1,000", "1e3", ".5", "5.", "0", "-1", "6 kW", "6kW", "(6)", "", "0.001", "1000000000000"]) show(`load ${JSON.stringify(k)}`, [FULL, row({ kw: k })].join("\n"));
say(); say("E. the equipment cells (device, rating, rating source, revision)");
show("all four filled", [FULL, row({ dev: "3P-MCB-1", rate: "25", src: "SYNTHETIC TEST TABLE - not a standard", rev: "SYNTH-REV-A" })].join("\n"));
show("device only", [FULL, row({ dev: "3P-MCB-1" })].join("\n"));
show("rating only", [FULL, row({ rate: "25" })].join("\n"));
show("rating and source, no device or revision", [FULL, row({ rate: "25", src: "SYNTHETIC TEST TABLE" })].join("\n"));
show("revision only", [FULL, row({ rev: "SYNTH-REV-A" })].join("\n"));
show("rating written with the unit: 25A", [FULL, row({ dev: "3P-MCB-1", rate: "25A", src: "T", rev: "A" })].join("\n"));
show("rating zero", [FULL, row({ dev: "3P-MCB-1", rate: "0", src: "T", rev: "A" })].join("\n"));
say(); say("F. the file and the header");
show("with a byte-order mark (Excel 'CSV UTF-8')", String.fromCharCode(0xfeff) + [FULL, row({})].join("\n"));
show("CRLF line ends", [FULL, row({})].join("\r\n"));
show("header in capitals", [FULL.toUpperCase(), row({})].join("\n"));
show("semicolon separated", [FULL.replace(/,/g, ";"), row({}).replace(/,/g, ";")].join("\n"));
show("tab separated", [FULL.replace(/,/g, String.fromCharCode(9)), row({}).replace(/,/g, String.fromCharCode(9))].join("\n"));
show("header 'Load (kW)' instead of 'load kw'", [FULL.replace("load kw", "Load (kW)"), row({})].join("\n"));
show("only the four required columns", ["circuit,board,way,load kw", "C1,DB-1,3,6"].join("\n"));
show("a circuit id with a comma, quoted", [FULL, row({ circuit: '"C1,C2"' })].join("\n"));
show("a title line above the header", ["Switchboard schedule DB-1", FULL, row({})].join("\n"));
show("the same file imported twice", [FULL, row({})].join("\n"), ["Imported from synthetic.csv, line 2"]);
say(); say("G. limits");
{
  const many = [FULL, ...Array.from({ length: 501 }, (_, i) => row({ circuit: "C" + (i + 1), way: String(i + 1) }))].join("\n");
  const r = run(many);
  say(`  501 rows: ${r.ok ? "KEPT" : "REFUSED " + ascii(r.problems[0]!)}`);
  const ok = [FULL, ...Array.from({ length: 500 }, (_, i) => row({ circuit: "C" + (i + 1), way: String(i + 1) }))].join("\n");
  const r2 = run(ok);
  say(`  500 rows: ${r2.ok ? "KEPT " + r2.loads.length + " loads and " + r2.ways.length + " ways" : "REFUSED " + ascii(r2.problems[0]!)}`);
}
say(); say("H. the same circuit on two rows (a circuit on two boards, or a repeated row)");
{
  const r = run([FULL, row({ circuit: "C1", board: "DB-1", way: "3" }), row({ circuit: "C1", board: "DB-2", way: "4" }), row({ circuit: "c1", board: "DB-1", way: "5" })].join("\n"));
  say(`  three rows C1/DB-1, C1/DB-2, c1/DB-1: ${r.ok ? "KEPT " + r.loads.length + " loads and " + r.ways.length + " ways (the importer does not compare rows with each other)" : "REFUSED " + ascii(r.problems[0]!)}`);
}
writeFileSync(join(here, "import-edges.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
