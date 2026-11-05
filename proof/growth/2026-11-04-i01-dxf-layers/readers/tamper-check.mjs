// The independent reader (read_i01_export.py) is only worth something if it fails when the file is wrong. This takes the DXF the journey exported (a real Export DXF click) and the expectation the
// journey wrote from the saved design, runs the reader on the untouched file (it must pass), then on copies with ONE thing changed each (it must fail, on the check that names that thing), and
// records all of it. The copies are made in a scratch folder inside this clone's node_modules/.cache/w-tmp and removed.
// Usage: node proof/growth/2026-11-04-i01-dxf-layers/readers/tamper-check.mjs [viewport] [out.json]      (default viewport: desktop-1280x800)
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const here = import.meta.dirname, packageDir = resolve(here, ".."), root = resolve(here, "..", "..", "..", "..");
const viewport = process.argv[2] && !process.argv[2].endsWith(".json") ? process.argv[2] : "desktop-1280x800";
const outFile = process.argv.find((a) => a.endsWith(".json"));
const dir = join(packageDir, "runs-green", viewport);
const text = readFileSync(join(dir, "architect-design-i01.dxf"), "utf8");
const expectedPath = join(dir, "expected-export.json");
const scratchBase = join(root, "node_modules", ".cache", "w-tmp");
mkdirSync(scratchBase, { recursive: true });
const scratch = mkdtempSync(join(scratchBase, "i01-tamper-"));
const reader = join(here, "read_i01_export.py");

function read(content, name) {
  const dxf = join(scratch, name + ".dxf"), out = join(scratch, name + ".json");
  writeFileSync(dxf, content);
  let status = 0, stdout = "";
  try { stdout = execFileSync("python", ["-I", reader, dxf, expectedPath, out], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }); } catch (e) { status = e.status ?? 1; stdout = String(e.stdout ?? ""); }
  const lines = stdout.split(/\r?\n/);
  return { status, passed: lines.filter((l) => l.startsWith("ok   ")).length, failed: lines.filter((l) => l.startsWith("FAIL ")).map((l) => l.slice(5).split(":")[0]) };
}
/** One replacement that must match exactly once (a string, or a RegExp with one capture group kept as $1). */
function once(source, from, to) {
  const n = from instanceof RegExp ? (source.match(new RegExp(from.source, "g")) ?? []).length : source.split(from).length - 1;
  if (n !== 1) throw new Error(`expected exactly one match for ${from}, found ${n}`);
  return source.replace(from, typeof to === "string" ? () => to : to);
}
/** The first match of a pattern that several entities share (at least one must exist). */
function firstOf(source, from, to) {
  if (!from.test(source)) throw new Error(`expected at least one match for ${from}`);
  return source.replace(from, to);
}
const plus = (value, by) => String(Number((Number(value) + by).toPrecision(12)));

const tampers = [
  { name: "the hidden layer is written not frozen", change: (t) => once(t, "\n2\nExisting\n70\n1\n", "\n2\nExisting\n70\n0\n"), expect: ["state-Existing"] },
  { name: "the locked layer is written not locked", change: (t) => once(t, "\n2\nProposed\n70\n4\n", "\n2\nProposed\n70\n0\n"), expect: ["state-Proposed"] },
  { name: "the file declares inches instead of millimetres", change: (t) => once(t, "\n9\n$INSUNITS\n70\n4\n", "\n9\n$INSUNITS\n70\n1\n"), expect: ["units"] },
  { name: "the hidden layer's entities are moved onto General", change: (t) => t.replaceAll("\n8\nExisting\n", "\n8\nGeneral\n"), expect: ["count-Existing", "polyline-one", "count-General"] },
  { name: "the polyline's first vertex is 0.1 mm east", change: (t) => once(t, /(\n0\nLWPOLYLINE\n100\nAcDbEntity\n8\nExisting\n100\nAcDbPolyline\n90\n4\n70\n1\n38\n[^\n]*\n10\n)500\.5\n/, (m, head) => `${head}500.6\n`), expect: ["polyline-vertices"] },
  { name: "the polyline is written open", change: (t) => once(t, /(\n0\nLWPOLYLINE\n100\nAcDbEntity\n8\nExisting\n100\nAcDbPolyline\n90\n4\n70\n)1\n/, (m, head) => `${head}0\n`), expect: ["polyline-closed"] },
  { name: "the spline's first control point is a millimetre east", change: (t) => once(t, "\n10\n12000\n20\n-2500\n", "\n10\n12001\n20\n-2500\n"), expect: ["spline-points"] },
  { name: "the spline's tolerance is written as 0.5", change: (t) => once(t, "\n44\n0.25\n", "\n44\n0.5\n"), expect: ["spline-tolerance"] },
  { name: "the circle's radius is a millimetre more", change: (t) => once(t, /(\n0\nCIRCLE\n100\nAcDbEntity\n8\nDrafting\n100\nAcDbCircle\n10\n[^\n]*\n20\n[^\n]*\n30\n[^\n]*\n40\n)([^\n]*)\n/, (m, head, r) => `${head}${plus(r, 1)}\n`), expect: ["circle-geometry"] },
  { name: "the arc's end angle is a degree more", change: (t) => once(t, /(\n0\nARC\n100\nAcDbEntity\n8\nDrafting\n100\nAcDbCircle\n(?:[^\n]*\n){8}100\nAcDbArc\n50\n[^\n]*\n51\n)([^\n]*)\n/, (m, head, e) => `${head}${plus(e, 1)}\n`), expect: ["arc-ends"] },
  { name: "the first line's far end is 0.1 mm out", change: (t) => firstOf(t, /(\n0\nLINE\n100\nAcDbEntity\n8\nDrafting\n100\nAcDbLine\n10\n[^\n]*\n20\n[^\n]*\n30\n[^\n]*\n11\n)([^\n]*)\n(?=21\n)/, (m, head, x) => `${head}${plus(x, 0.1)}\n`), expect: ["lines"] },
  { name: "the note on the hidden layer reads EXISTING WALM", change: (t) => once(t, "\n1\nEXISTING WALL\n", "\n1\nEXISTING WALM\n"), expect: ["text-one-0"] },
  { name: "the note on the locked layer is a millimetre east", change: (t) => once(t, /(\n0\nTEXT\n100\nAcDbEntity\n8\nProposed\n100\nAcDbText\n10\n)([^\n]*)\n/, (m, head, x) => `${head}${plus(x, 1)}\n`), expect: ["text-place-1"] },
  { name: "an attribute value A-7 is written A-8", change: (t) => once(t, "\n1\nA-7\n", "\n1\nA-8\n"), expect: ["insert-attrib-0"] },
  { name: "the turned INSERT is scaled 3 instead of 2", change: (t) => once(t, "\n41\n2\n42\n2\n43\n2\n", "\n41\n3\n42\n3\n43\n3\n"), expect: ["insert-attrib-1", "insert-placed-1"] },
  { name: "the turned INSERT's turn is a degree more", change: (t) => once(t, /(\n43\n2\n50\n)([^\n]*)\n/, (m, head, a) => `${head}${plus(a, 1)}\n`), expect: ["insert-placed-1"] },
];

const results = { viewport, file: `runs-green/${viewport}/architect-design-i01.dxf`, bytes: text.length, untouched: read(text, "untouched"), tampered: [] };
let ok = results.untouched.status === 0 && results.untouched.failed.length === 0;
for (const t of tampers) {
  let r;
  try { r = read(t.change(text), t.name.replace(/\W+/g, "-").slice(0, 40)); } catch (e) { results.tampered.push({ tamper: t.name, error: e.message, caught: false }); console.log(`NOT RUN ${t.name}: ${e.message}`); ok = false; continue; }
  const caught = r.status !== 0 && t.expect.every((id) => r.failed.includes(id));
  results.tampered.push({ tamper: t.name, expectedFailing: t.expect, readerStatus: r.status, failed: r.failed, caught });
  console.log(`${caught ? "caught " : "NOT CAUGHT "}${t.name}: reader exit ${r.status}, failed ${JSON.stringify(r.failed)}`);
  if (!caught) ok = false;
}
console.log(`untouched file: reader exit ${results.untouched.status}, ${results.untouched.passed} checks held, ${results.untouched.failed.length} failed`);
rmSync(scratch, { recursive: true, force: true });
results.result = ok ? "PASS" : "FAIL";
if (outFile) writeFileSync(resolve(root, outFile), JSON.stringify(results, null, 2) + "\n");
console.log(results.result);
process.exitCode = ok ? 0 : 1;
