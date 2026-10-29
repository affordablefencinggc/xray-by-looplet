// C-07 and U-10 red runs: break one thing at a time, run the suite that carries the selection and batch tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-29-selection-batch/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one C-07 or U-10 test red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/architect.test.ts"];
const selection = "src/studio/architect/selection.ts", batch = "src/studio/architect/batchEdit.ts";
const MINE = /^(C-07:|U-10:)/;

const mutations = [
  // selection.ts
  { name: "a window takes an object when any part of its drawing is inside (some for every)", file: selection,
    from: "parts.every((part) => partInside(part, rect))", to: "parts.some((part) => partInside(part, rect))" },
  { name: "a crossing takes an object only when every part of its drawing touches (every for some)", file: selection,
    from: "parts.some((part) => partTouches(part, rect))", to: "parts.every((part) => partTouches(part, rect))" },
  { name: "a point on the boundary of the rectangle is not inside it", file: selection,
    from: "pt[0] >= r.x0 - EPS && pt[0] <= r.x1 + EPS", to: "pt[0] > r.x0 && pt[0] < r.x1" },
  { name: "a circle is taken when the rectangle is wholly inside it (the farthest-corner test dropped)", file: selection,
    from: "Math.hypot(nx, ny) <= part.radius + EPS && Math.hypot(fx, fy) >= part.radius - EPS", to: "Math.hypot(nx, ny) <= part.radius + EPS" },
  { name: "a curve is sampled in the opposite direction to the one the plan draws", file: selection,
    from: "const t = a + (prim.clockwise ? -1 : 1) * (delta * i) / steps;", to: "const t = a + (prim.clockwise ? 1 : -1) * (delta * i) / steps;" },
  { name: "the section line is not among the objects of a level", file: selection,
    from: "  out.push(SECTION_ID);\n  return out;", to: "  return out;" },
  { name: "grid lines are left out of every level", file: selection,
    from: 'kind === "grid" ? levelId : record.levelId', to: 'kind === "grid" ? "" : record.levelId' },
  { name: "a room tag, which has only a label, is never taken by a rectangle", file: selection,
    from: 'if (!parts.get(id)?.length) parts.set(id, [{ type: "point", at }]);', to: 'if (false) parts.set(id, [{ type: "point", at }]);' },
  { name: "toggle adds an id that is already selected instead of removing it", file: selection,
    from: "    if (out.has(id)) out.delete(id);\n    else out.add(id);", to: "    out.add(id);" },
  { name: "the Design objects list leaves out the grid lines (so its count is short)", file: selection,
    from: 'if (kind === "section") continue;', to: 'if (kind === "section" || kind === "grid") continue;' },
  // batchEdit.ts
  { name: "a batch edit sets the field on every object of the kind, not only the selected ones", file: batch,
    from: "if (wanted.has(record.id)) record[key] = value;", to: "record[key] = value;" },
  { name: "a field is never reported as mixed", file: batch,
    from: "mixed = rows.some((record) => record[key] !== first);", to: "mixed = false;" },
  { name: "deleting a wall leaves the openings it hosts", file: batch,
    from: "q.openings = q.openings.filter((o) => !gone.has(o.id) && !gone.has(o.wallId));", to: "q.openings = q.openings.filter((o) => !gone.has(o.id));" },
  { name: "deleting a wall leaves the dimensions it hosts", file: batch,
    from: "q.dimensions = q.dimensions.filter((d) => !gone.has(d.id) && !gone.has(d.wallId));", to: "q.dimensions = q.dimensions.filter((d) => !gone.has(d.id));" },
  { name: "the preview does not say the section line stays", file: batch,
    from: 'const notes = ids.includes(SECTION_ID) ? ["The section line stays: a design always has one."] : [];', to: "const notes: string[] = [];" },
  { name: "the comparison counts a revision number change as a change", file: batch,
    from: 'filter((key) => key !== "revision" && stable(old[key]) !== stable(next[key]))', to: "filter((key) => stable(old[key]) !== stable(next[key]))" },
  { name: "a refusal by the design is not reported, so a refused batch looks applicable", file: batch,
    from: "return { items: diffDesigns(p, draft), refusal: describeDesignError(error, draft), notes, draft };", to: "return { items: diffDesigns(p, draft), refusal: null, notes, draft };" },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => MINE.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const target = path.join(root, m.file);
  const original = fs.readFileSync(target);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${m.file} does not round-trip as UTF-8`);
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(target, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(target, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
