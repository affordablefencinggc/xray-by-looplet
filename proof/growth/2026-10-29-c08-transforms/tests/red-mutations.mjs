// C-08 red runs: break one thing at a time in the transform engine, run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-c08-transforms/tests/red-mutations.mjs [out.json]      (add --check to only verify that every mutation matches exactly once and run nothing)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/transforms.test.ts", "src/studio/architect/freeDimensions.test.ts"];
const T = "src/studio/architect/transforms.ts", B = "src/studio/architect/batchEdit.ts", P = "src/studio/architect/displayNumbers.ts";

const mutations = [
  // moving, turning, scaling
  { name: "a move adds the X step to Y as well as X", file: T,
    from: "return (pt) => [r6(pt[0] + t.dx), r6(pt[1] + t.dy)];", to: "return (pt) => [r6(pt[0] + t.dx), r6(pt[1] + t.dx)];" },
  { name: "a turn goes the other way (the sign of the sine is wrong)", file: T,
    from: "return [r6(t.about[0] + x * cos - y * sin), r6(t.about[1] + x * sin + y * cos)];", to: "return [r6(t.about[0] + x * cos + y * sin), r6(t.about[1] - x * sin + y * cos)];" },
  { name: "positions are not rounded, so a quarter turn leaves noise in the last digits", file: T,
    from: "const r6 = (value: number) => Math.round(value * 1e6) / 1e6;", to: "const r6 = (value: number) => value;" },
  { name: "a scale leaves a circle's radius as it was", file: T,
    from: 'if (t.kind === "scale") c.radius = r6(c.radius * t.factor);', to: 'if (t.kind === "scale") c.radius = c.radius;' },
  { name: "a scale leaves a curve's radius as it was", file: T,
    from: 'if (t.kind === "scale") a.radius = r6(a.radius * t.factor);', to: 'if (t.kind === "scale") a.radius = a.radius;' },
  { name: "a scale leaves the doors and windows where they were along their wall", file: T,
    from: 'if (t.kind === "scale") for (const o of q.openings) if (o.wallId === w.id) o.offset = r6(o.offset * t.factor);', to: "" },
  { name: "a turn does not turn a curve's angles", file: T,
    from: 'if (t.kind === "rotate") { a.startAngle += radians; a.endAngle += radians; }', to: "" },
  { name: "a grid line moves by both steps, not only the one across it", file: T,
    from: "g.position = r6(g.position + (axis === 0 ? t.dx : t.dy));", to: "g.position = r6(g.position + t.dx + t.dy);" },
  { name: "a grid line is turned by any angle, not only a half turn", file: T,
    from: "else if (turned === 180) g.position", to: "else if (turned !== 0) g.position" },
  // who goes with what
  { name: "a door selected without its wall is not held back (every wall counts as selected)", file: T,
    from: "const wallIds = new Set(p.walls.filter((w) => chosen.has(w.id)).map((w) => w.id));", to: "const wallIds = new Set(p.walls.map((w) => w.id));" },
  { name: "a dimension that follows an element that is not selected is moved anyway", file: T,
    from: "      if (stuck) {", to: "      if (false as boolean) {" },
  { name: "the closed rooms that change are not mentioned", file: T,
    from: "notes.push(...looseDimensionNotes(p, moving), ...roomNotes(p, q, p.walls.filter((w) => moving.has(w.id)).map((w) => w.levelId)));", to: "notes.push(...looseDimensionNotes(p, moving));" },
  { name: "a free dimension picked on a moving wall but not attached to it is not mentioned", file: T,
    from: "notes.push(...looseDimensionNotes(p, moving), ...roomNotes(", to: "notes.push(...roomNotes(" },
  { name: "a scale of exactly 1 is accepted", file: T,
    from: 'if (t.factor === 1) return "A scale factor of 1 changes nothing.";', to: "" },
  { name: "a turn of 360 degrees is accepted", file: T,
    from: 'if (turn(t.degrees)[0] === 1) return "A turn of 0 degrees (or a whole number of full turns) changes nothing.";', to: "" },
  { name: "the centre of a selection is its lower left corner", file: T,
    from: "return [r6((Math.min(...xs) + Math.max(...xs)) / 2), r6((Math.min(...ys) + Math.max(...ys)) / 2)];", to: "return [r6(Math.min(...xs)), r6(Math.min(...ys))];" },
  // copying
  { name: "a copy keeps the id of the original", file: T,
    from: "copy.id = uuid(); copy.revision = 1;", to: "copy.revision = 1;" },
  { name: "a copied window keeps the tag of the original", file: T,
    from: "copy.tag = nextName(tags, o.tag, 30, true);", to: "copy.tag = o.tag;" },
  { name: "a copied wall keeps the layer ids of the original", file: T,
    from: "copy.layers = copy.layers.map((layer) => ({ ...layer, id: uuid() }));", to: "copy.layers = copy.layers;" },
  { name: "a copy keeps the existing, demolished or repaired status of the original", file: T,
    from: "    delete item.lifecycle;\n    delete item.repairBasis;", to: "    delete item.repairBasis;" },
  { name: "a copied wall does not bring the dimension it hosts", file: T,
    from: "const host = made.get(d.wallId);\n    if (!host) continue;", to: "const host = made.get(d.wallId);\n    if (!host || true) continue;" },
  { name: "the section line is not left out of a copy (and so is not mentioned)", file: T,
    from: '} else if (kind === "section" && forCopy) {', to: '} else if (kind === "section" && !forCopy && false) {' },
  { name: "a copied dimension keeps following the original's wall", file: T,
    from: "if (mapped) ref.id = mapped;", to: "if (mapped) ref.id = ref.id;" },
  { name: "a copied dimension whose wall was not copied keeps its references", file: T,
    from: "else { delete refsOf(copy)[key]; notes.add(", to: "else { notes.add(" },
  { name: "any number of copies is accepted", file: T,
    from: "export const MAX_COPIES = 100;", to: "export const MAX_COPIES = 100000;" },
  { name: "every copy in a row is placed at the first step", file: T,
    from: 'places.push({ kind: "move", dx: plan.dx * k, dy: plan.dy * k });', to: 'places.push({ kind: "move", dx: plan.dx, dy: plan.dy });' },
  { name: "an array puts the columns down and the rows across", file: T,
    from: 'places.push({ kind: "move", dx: plan.dx * column, dy: plan.dy * row });', to: 'places.push({ kind: "move", dx: plan.dx * row, dy: plan.dy * column });' },
  { name: "copies round a point are all turned by the same step", file: T,
    from: 'places.push({ kind: "rotate", about: plan.about, degrees: plan.degrees * k });', to: 'places.push({ kind: "rotate", about: plan.about, degrees: plan.degrees });' },
  { name: "a copy takes the first name that carries on, without checking it is free", file: T,
    from: "if (!has(candidate)) return candidate;", to: "return candidate;" },
  // the length on the screen
  { name: "the screens show a worked-out length with all its digits, 4676.225999999999 and all", file: P,
    from: "export const shownMm = (value: number) => Math.round(value * 1000) / 1000;", to: "export const shownMm = (value: number) => value;" },
  // the preview
  { name: "the preview says an end changed, not where it was and where it will be", file: B,
    from: 'Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === "number");', to: "false;" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    const text = fs.readFileSync(path.join(root, m.file), "utf8"), count = text.split(m.from).length - 1;
    console.log(`${count === 1 ? "ok   " : "FAIL "}${count} match(es): ${m.name}`);
    if (count !== 1) process.exitCode = 1;
  }
  process.exit();
}

function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${m.file} does not round-trip as UTF-8`);
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2] && !process.argv[2].startsWith("--")) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
