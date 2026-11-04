// The independent reader (ezdxf-read.py) is only worth something if it fails when the file is wrong. This reads the three DXFs the journeys exported, runs the reader on them (it must pass), then on copies
// with one thing changed each (it must fail, on the check that names that thing), and records all of it. The copies are made in a temporary folder and removed.
// Usage: node proof/growth/2026-10-30-c06-drawing-layers/readers/tamper-check.mjs [viewport] [out.json]      (default viewport: desktop-1280x800)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const viewport = process.argv[2] && !process.argv[2].endsWith(".json") ? process.argv[2] : "desktop-1280x800";
const outFile = process.argv.find((a) => a.endsWith(".json"));
const P = "proof/growth/";
const sources = {
  layers: P + `2026-10-30-c06-drawing-layers/runs/${viewport}/architect-design-layers.dxf`,
  world: P + `2026-10-30-c05-coordinate-systems/runs/${viewport}/architect-design-world.dxf`,
  curves: P + `2026-10-30-c01-c02-polyline-spline/runs/${viewport}/architect-design-curves.dxf`,
};
const text = Object.fromEntries(Object.entries(sources).map(([k, f]) => [k, fs.readFileSync(path.join(root, f), "utf8")]));
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ezdxf-tamper-"));
const reader = path.join(root, P + "2026-10-30-c06-drawing-layers/readers/ezdxf-read.py");

function read(files, name) {
  const paths = Object.fromEntries(Object.entries(files).map(([k, t]) => { const p = path.join(scratch, `${name}-${k}.dxf`); fs.writeFileSync(p, t); return [k, p]; }));
  const out = path.join(scratch, `${name}.json`);
  const r = spawnSync("python", ["-I", reader, paths.layers, paths.world, paths.curves, out], { encoding: "utf8" });
  const failed = (r.stdout ?? "").split(/\r?\n/).filter((l) => l.startsWith("FAIL ")).map((l) => l.slice(5));
  const passed = (r.stdout ?? "").split(/\r?\n/).filter((l) => l.startsWith("ok   ")).length;
  return { status: r.status, passed, failed, stderr: (r.stderr ?? "").split(/\r?\n/).slice(-3).join(" | ") };
}
/** One replacement that must match exactly once. */
function once(source, from, to) {
  const n = source.split(from).length - 1;
  if (n !== 1) throw new Error(`expected exactly one match for ${JSON.stringify(from)}, found ${n}`);
  return source.replace(from, () => to);
}

const tampers = [
  { name: "the hidden layer is written not frozen", file: "layers", change: (t) => once(t, "2\nExisting\n70\n1\n", "2\nExisting\n70\n0\n"), expect: /Existing is frozen/ },
  { name: "the locked layer is written not locked", file: "layers", change: (t) => once(t, "2\nProposed\n70\n4\n", "2\nProposed\n70\n0\n"), expect: /Proposed is locked/ },
  { name: "the hidden layer's objects are moved onto General", file: "layers", change: (t) => t.replaceAll("\n8\nExisting\n", "\n8\nGeneral\n"), expect: /what is on the hidden layer is still in the file/ },
  { name: "Grid A's UCS origin is a millimetre east of where the design puts it", file: "world", change: (t) => once(t, "\n10\n503211700\n20\n6945116850\n30\n12500\n", "\n10\n503211701\n20\n6945116850\n30\n12500\n"), expect: /Grid A's origin is the design point/ },
  { name: "the section line is written without the project height", file: "world", change: (t) => once(t, "\n10\n503210500\n20\n6945118450\n30\n12500\n11\n503219500\n21\n6945118450\n31\n12500\n", "\n10\n503210500\n20\n6945118450\n30\n0\n11\n503219500\n21\n6945118450\n31\n0\n"), expect: /section line is where the world puts it/ },
  { name: "the polyline's first vertex is 0.1 mm east", file: "curves", change: (t) => once(t, "\n90\n4\n70\n1\n38\n0\n10\n500.5\n", "\n90\n4\n70\n1\n38\n0\n10\n500.6\n"), expect: /vertices exactly/ },
  { name: "the polyline is written open", file: "curves", change: (t) => once(t, "\n90\n4\n70\n1\n38\n0\n10\n500.5\n", "\n90\n4\n70\n0\n38\n0\n10\n500.5\n"), expect: /reads it as closed/ },
  { name: "the spline's first control point is a millimetre east", file: "curves", change: (t) => once(t, "\n10\n12000\n20\n-2500\n", "\n10\n12001\n20\n-2500\n"), expect: /six control points exactly/ },
  { name: "the spline's tolerance is written as 0.5", file: "curves", change: (t) => once(t, "\n44\n0.25\n", "\n44\n0.5\n"), expect: /fit tolerance/ },
];

const results = { viewport, untouched: read(text, "untouched"), tampered: [] };
let ok = results.untouched.status === 0 && results.untouched.failed.length === 0;
for (const t of tampers) {
  const copy = { ...text, [t.file]: t.change(text[t.file]) }, r = read(copy, t.name.replace(/\W+/g, "-").slice(0, 40));
  const caught = r.status !== 0 && r.failed.some((f) => t.expect.test(f));
  results.tampered.push({ tamper: t.name, file: t.file, readerStatus: r.status, failed: r.failed, caught });
  console.log(`${caught ? "caught " : "NOT CAUGHT "}${t.name}: reader exit ${r.status}, failed ${JSON.stringify(r.failed.map((f) => f.slice(0, 80)))}`);
  if (!caught) ok = false;
}
console.log(`untouched files: reader exit ${results.untouched.status}, ${results.untouched.passed} checks held, ${results.untouched.failed.length} failed`);
fs.rmSync(scratch, { recursive: true, force: true });
results.result = ok ? "PASS" : "FAIL";
if (outFile) fs.writeFileSync(path.join(root, outFile), JSON.stringify(results, null, 2) + "\n");
console.log(results.result);
process.exitCode = ok ? 0 : 1;
