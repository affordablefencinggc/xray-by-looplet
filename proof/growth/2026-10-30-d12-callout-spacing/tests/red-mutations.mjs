// D-12 callout spacing, deliberate breaks: break one thing at a time in the spacing rule and in the places that use it, run the suites that carry the tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-30-d12-callout-spacing/tests/red-mutations.mjs [out.json]      (--check only verifies that every mutation matches exactly once)
// Every mutation must match its target text exactly once and turn at least one test red. The files are put back from their own bytes afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/architect/sheetCalloutSpacing.test.ts", "src/studio/architect/sheetExport.test.ts"];
const S = "src/studio/architect/sheetCalloutSpacing.ts", C = "src/studio/architect/sheetCallouts.ts", P = "src/studio/architect/sheetCalloutPlacements.ts", G = "src/studio/architect/sheetCalloutGeometry.ts";

const mutations = [
  // what overlaps
  { name: "side-by-side footprints that only touch count as an overlap", file: S, from: "< FOOTPRINT_WIDTH_MM - EPS", to: "< FOOTPRINT_WIDTH_MM + EPS" },
  { name: "footprints one above the other that only touch count as an overlap", file: S, from: "< FOOTPRINT_HEIGHT_MM - EPS;", to: "< FOOTPRINT_HEIGHT_MM + EPS;" },
  { name: "the sideways distance is ignored: only height decides an overlap", file: S, from: "Math.abs(a.x - b.x) < FOOTPRINT_WIDTH_MM - EPS && ", to: "" },
  { name: "the room a callout keeps is 10 mm across instead of 20", file: G, from: "export const FOOTPRINT_HALF_WIDTH_MM = 10;", to: "export const FOOTPRINT_HALF_WIDTH_MM = 5;" },
  { name: "the room a callout keeps leaves out its bubble", file: G, from: "FOOTPRINT_HEIGHT_MM = CALLOUT_RADIUS_MM + CAPTION_DEPTH_MM;", to: "FOOTPRINT_HEIGHT_MM = CAPTION_DEPTH_MM;" },
  { name: "the room under a bubble leaves out the clearance below the last caption", file: G, from: "(CAPTION_LINES_MAX - 1) * CAPTION_STEP_MM + CAPTION_CLEARANCE_MM;", to: "(CAPTION_LINES_MAX - 1) * CAPTION_STEP_MM;" },
  // where a callout goes
  { name: "a callout is moved to the farthest candidate instead of the nearest", file: S, from: "candidates.sort((a, b) => a.d - b.d ||", to: "candidates.sort((a, b) => b.d - a.d ||" },
  { name: "a tie in distance goes to the top of the paper instead of the foot", file: S, from: "|| b.y - a.y ||", to: "|| a.y - b.y ||" },
  { name: "a tie in height goes to the right instead of the left", file: S, from: "|| a.x - b.x);", to: "|| b.x - a.x);" },
  { name: "a place below the lowest the frame allows (into the title block) is accepted", file: S, from: "c.y <= limits.maxY + EPS", to: "true" },
  { name: "a place left of the frame is accepted", file: S, from: "c.x >= limits.minX - EPS", to: "true" },
  { name: "a place is accepted even when it overlaps a callout already kept", file: S, from: "&& !fixed.some((f) => overlaps(c, f));", to: ";" },
  { name: "a callout that was moved is not remembered, so the next one can land on it", file: S, from: "    kept.push(found);\n", to: "" },
  { name: "a callout that has room is searched for a new place anyway", file: S, from: "if (!kept.some((k) => overlaps(spot, k)))", to: "if (false)" },
  { name: "a callout with no clear place is not marked crowded", file: S, from: "moved: false, crowded: true }", to: "moved: false, crowded: false }" },
  { name: "the search never gives up, so a full paper is never reported", file: S, from: "if (radius > reach) return null;", to: "if (radius > reach) return { x: at.x, y: at.y };" },
  // what is said
  { name: "the note swaps lower and higher", file: S, from: '${dy > 0 ? "lower" : "higher"}', to: '${dy > 0 ? "higher" : "lower"}' },
  { name: "the note leaves out a vertical shift of less than 5 mm", file: S, from: "Math.abs(dy) >= 0.05", to: "Math.abs(dy) >= 5" },
  // the places that use it
  { name: "a sheet's callouts are returned as placed when a paper is given", file: C, from: "  if (!paper) return out;\n", to: "  return out;\n" },
  { name: "a moved callout is returned at the place it was placed", file: C, from: "{ ...callout, x: s.x, y: s.y, placedAt: { x: callout.x, y: callout.y } }", to: "{ ...callout, placedAt: { x: callout.x, y: callout.y } }" },
  { name: "a moved callout does not record where it was placed", file: C, from: "y: s.y, placedAt: { x: callout.x, y: callout.y } }", to: "y: s.y }" },
  { name: "a crowded callout is not reported", file: C, from: "s.crowded ? { ...callout, crowded: true } : callout", to: "callout" },
  { name: "placing a callout again leaves it where it was in the list, so the older one keeps priority", file: P, from: "return [...others, placement];", to: "return kept.some((p) => p.referenceId === referenceId) ? kept.map((p) => (p.referenceId === referenceId ? placement : p)) : [...kept, placement];" },
  { name: "moving one of the 200 placed callouts is refused as a 201st", file: P, from: "others.length === kept.length && kept.length >= CALLOUT_PLACEMENT_LIMIT", to: "kept.length >= CALLOUT_PLACEMENT_LIMIT" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) {
    const count = fs.readFileSync(path.join(root, m.file), "utf8").split(m.from).length - 1;
    console.log(`${count === 1 ? "ok   " : "FAIL "}${count} match(es): ${m.name}`);
    if (count !== 1) process.exitCode = 1;
  }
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
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally {
    fs.writeFileSync(file, bytes);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2] && !process.argv[2].startsWith("--")) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
