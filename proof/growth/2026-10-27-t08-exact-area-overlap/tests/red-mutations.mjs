// HISTORICAL since 2026-10-28: two of the nine target texts below (the half line check, the share return) changed with the review fixes, so this runner now stops at "expected exactly 1
// match". The same breaks, with current text, are the first block of proof/growth/2026-10-28-t08-fixes/tests/red-mutations.mjs. tests/red-mutations.json is the result of this runner at commit 821f410a.
// T-08 red runs: break one thing at a time (and, once, put the previous takeoffItems.ts back with git show), run the T-08 suite, record which tests
// go red, restore the file. Usage: node proof/growth/2026-10-27-t08-exact-area-overlap/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suite = "src/studio/takeoffAreaDuplicates.test.ts";
const items = "src/studio/takeoffItems.ts", module_ = "src/studio/takeoffAreaOverlap.ts";
const PREVIOUS_TIP = "e6fe47a5";

const mutations = [
  { name: "deductions are dropped before the overlap is measured", file: items,
    from: "      holes: (annotation.measurement?.holes ?? []).map((hole) => hole.map((p) => ({ x: p.x, y: p.y }))),\n", to: "      holes: [],\n" },
  { name: "the module ignores deductions", file: module_,
    from: "  const region = holes.length ? (clipping.difference(filled, ...holes.map((hole) => [hole] as Region)) as Region) : filled;", to: "  const region = filled;" },
  { name: "the smaller one is judged on the outline, not on the net area", file: module_,
    from: "  return { region, area: regionArea(region), box:", to: "  return { region, area: ringArea(outline), box:" },
  { name: "the half line is strict: a pair at exactly half is not held", file: items,
    from: "if (coverShare(a.prepared!, b.prepared!) < AREA_DUPLICATE_SHARE - AREA_SHARE_TOLERANCE) continue;", to: "if (coverShare(a.prepared!, b.prepared!) <= AREA_DUPLICATE_SHARE) continue;" },
  { name: "no tolerance for floating point at the half line", file: items,
    from: "const AREA_SHARE_TOLERANCE = 1e-9;", to: "const AREA_SHARE_TOLERANCE = 0;" },
  { name: "deduction corners do not count toward the scan limit", file: items,
    from: "c.ring.length + c.holes.reduce((count, hole) => count + hole.length, 0) > MAX_AREA_VERTICES", to: "c.ring.length > MAX_AREA_VERTICES" },
  { name: "an outline with fewer than three corners reads as no overlap instead of throwing", file: module_,
    from: "  if (ring.length < 3) throw new Error(`${what} needs at least three corners.`);", to: "  if (ring.length < 3) return [];" },
  { name: "the share is rounded to the nearest 1/64, as coarse as the old grid", file: module_,
    from: "  return Math.min(1, shared / smaller);", to: "  return Math.round(Math.min(1, shared / smaller) * 64) / 64;" },
  { name: "the previous takeoffItems.ts (64 x 64 grid, outer outlines) is put back", file: items, previous: true },
];

function runSuite() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", suite], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => !/^T-08 /.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const baseline = runSuite();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suite must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file, "utf8");
  let mutated;
  if (m.previous) {
    const git = spawnSync("git", ["show", `${PREVIOUS_TIP}:${m.file}`], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (git.status !== 0) throw new Error(`git show ${PREVIOUS_TIP}:${m.file} failed`);
    mutated = git.stdout;
  } else {
    const count = original.split(m.from).length - 1;
    if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
    mutated = original.replace(m.from, () => m.to);
  }
  try {
    fs.writeFileSync(file, mutated);
    const run = runSuite();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.fail > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.fail} failing`);
    for (const f of run.failed) console.log(`      - ${f}`);
    if (run.fail === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuite();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suite, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
