// C-08 copy to another level: deliberate breaks of how a copy plan of kind "level" puts one copy of the selection on another level (where each copy goes, the refusals, grid lines, the notes about objects the level already
// holds and about wall heights, the room notes, the description), run against the copy-to-level suite and the existing transform suite; each must go red. The panel's selector is proved by the browser journey's own breaks.
// Usage: node proof/growth/2026-10-31-c08-copy-to-level/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const TR = "src/studio/architect/transforms.ts";
const suites = ["transformsToLevel", "transforms"].map((n) => "src/studio/architect/" + n + ".test.ts");
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  // where each copy goes
  { name: "a copy is not put on the level asked for", file: TR, from: 'if (toLevel && "levelId" in copy) (copy as { levelId: string }).levelId = toLevel; return copy; };', to: "return copy; };" },
  { name: "the level is taken from the plan's first level, not the one chosen", file: TR, from: "extra, level?.id));", to: "extra, p.levels[0]!.id));" },
  { name: "the shift on the new level is ignored", file: TR, from: 'places.push({ kind: "move", dx: plan.dx, dy: plan.dy });', to: 'places.push({ kind: "move", dx: 0, dy: 0 });' },
  { name: "the shift is applied twice", file: TR, from: 'places.push({ kind: "move", dx: plan.dx, dy: plan.dy });', to: 'places.push({ kind: "move", dx: plan.dx * 2, dy: plan.dy * 2 });' },
  { name: "grid lines are copied to another level too", file: TR, from: '    if (toLevel) { notes.add("Grid lines belong to the drawing, not to a level, so they were not copied to another level."); continue; }' + String.fromCharCode(10), to: "" },
  { name: "the note about grid lines is not said", file: TR, from: 'notes.add("Grid lines belong to the drawing, not to a level, so they were not copied to another level.");', to: "" },
  // the refusals and the numbers
  { name: "a level that is not the design's is accepted", file: TR, from: '    if (!level) return empty(p, [], "Choose a level of the design to copy to.");' + String.fromCharCode(10), to: "" },
  { name: "a copy with no shift onto the level the objects are on is accepted", file: TR, from: "if (plan.dx === 0 && plan.dy === 0 && on.length > 0 && on.every((id) => id === level.id))", to: "if (false)" },
  { name: "a copy is refused when only some objects are on the level", file: TR, from: "on.length > 0 && on.every((id) => id === level.id))", to: "on.length > 0 && on.some((id) => id === level.id))" },
  { name: "a selection with no level (grid lines only) is refused as already on the level", file: TR, from: "on.length > 0 && on.every((id) => id === level.id))", to: "on.every((id) => id === level.id))" },
  { name: "a step that is not a number is accepted", file: TR, from: 'if (!Number.isFinite(plan.dx) || !Number.isFinite(plan.dy)) return "Give the shift on the new level as two numbers', to: 'if (false) return "Give the shift on the new level as two numbers' },
  { name: "a shift beyond the limit is accepted", file: TR, from: 'return "A shift can be at most 1,000,000 mm in each direction.";', to: 'return null;' },
  // the notes
  { name: "copies on top of existing walls are not noticed", file: TR, from: 'wallCopies.filter((w) => wallsOn.some((o) => sameEnds(w.a, w.b, o.a, o.b))).length', to: "0" },
  { name: "a wall that is the existing one reversed is not noticed", file: TR, from: "(samePoints([a, b], [c, d]) || samePoints([a, b], [d, c]))", to: "samePoints([a, b], [c, d])" },
  { name: "copies on top of existing slabs are not noticed", file: TR, from: "slabCopies.filter((s) => slabsOn.some((o) => samePoints(s.points, o.points))).length", to: "0" },
  { name: "copies on top of existing roofs are not noticed", file: TR, from: "roofCopies.filter((r) => roofsOn.some((o) => samePoints(r.points, o.points))).length", to: "0" },
  { name: "copies on top of existing lines are not noticed", file: TR, from: "lineCopies.filter((l) => linesOn.some((o) => sameEnds(l.a, l.b, o.a, o.b))).length", to: "0" },
  { name: "objects on another level count as already there", file: TR, from: "here = <T extends { levelId: string }>(list: T[]) => list.filter((e) => e.levelId === level.id);", to: "here = <T extends { levelId: string }>(list: T[]) => list;" },
  { name: "the note does not say they are not merged", file: TR, from: "They are separate objects, not merged: remove the ones you do not want before or after copying.", to: "" },
  { name: "a wall of another height than the level is not noticed", file: TR, from: "const off = wallCopies.filter((w) => w.height !== level.height);", to: "const off = wallCopies.filter(() => false);" },
  { name: "the heights note names the wrong level height", file: TR, from: "; ${level.name} is ${level.height} mm high.", to: "; ${level.name} is ${level.elevation} mm high." },
  { name: "the room note is for the level the walls came from", file: TR, from: "roomNotes(p, q, level ? [level.id] : p.walls.filter((w) => sorted.moving.has(w.id)).map((w) => w.levelId))", to: "roomNotes(p, q, p.walls.filter((w) => sorted.moving.has(w.id)).map((w) => w.levelId))" },
  // the description
  { name: "the description leaves out the level", file: TR, from: '`Copy ${what} to ${levels.find((l) => l.id === plan.toLevelId)?.name ?? "another level"}', to: '`Copy ${what} to another level' },
  { name: "the description leaves out the shift", file: TR, from: '${plan.dx || plan.dy ? `, shifted ${shownNumber(plan.dx)}, ${shownNumber(plan.dy)} mm` : ""}`;', to: '`;' },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) { try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; } }
  process.exit();
}
function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}
const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  try {
    fs.writeFileSync(file, applyBreak(m, text));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally { fs.writeFileSync(file, bytes); }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
