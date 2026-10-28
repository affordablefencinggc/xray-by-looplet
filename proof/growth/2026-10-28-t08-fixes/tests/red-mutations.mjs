// T-08 review fixes, red runs: break one thing at a time, run the suites that carry the T-08 tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-28-t08-fixes/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are restored byte for byte afterwards (also when a run throws).
// The first block repeats the original T-08 breaks (proof/growth/2026-10-27-t08-exact-area-overlap/tests/red-mutations.mjs) against the code as it now stands, with the target text brought up to
// date; the second block is new with the review fixes.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const suites = ["src/studio/takeoffAreaDuplicates.test.ts"];
const items = "src/studio/takeoffItems.ts", module_ = "src/studio/takeoffAreaOverlap.ts";

const mutations = [
  // ---- the original T-08 breaks, still caught ----
  { name: "deductions are dropped before the overlap is measured", file: items,
    from: "      holes: (annotation.measurement?.holes ?? []).map((hole) => hole.map((p) => ({ x: p.x, y: p.y }))),\n", to: "      holes: [],\n" },
  { name: "the module ignores deductions", file: module_,
    from: "  const region = holes.length ? (clipping.difference(filled, ...holes.map((hole) => [hole] as Region)) as Region) : filled;", to: "  const region = filled;" },
  { name: "the smaller one is judged on the outline, not on the net area", file: module_,
    from: "  return { region, area: regionArea(region), box:", to: "  return { region, area: ringArea(outline), box:" },
  { name: "the half line is strict: a pair at exactly half is not held", file: items,
    from: "        if (share < AREA_DUPLICATE_SHARE - AREA_SHARE_TOLERANCE) continue;", to: "        if (share <= AREA_DUPLICATE_SHARE) continue;" },
  { name: "no tolerance for floating point at the half line", file: items,
    from: "const AREA_SHARE_TOLERANCE = 1e-9;", to: "const AREA_SHARE_TOLERANCE = 0;" },
  { name: "deduction corners do not count toward the scan limit", file: items,
    from: "c.ring.length + c.holes.reduce((count, hole) => count + hole.length, 0) > MAX_AREA_VERTICES", to: "c.ring.length > MAX_AREA_VERTICES" },
  { name: "an outline with fewer than three corners reads as no overlap instead of throwing", file: module_,
    from: "  if (ring.length < 3) throw new Error(`${what} needs at least three corners.`);", to: "  if (ring.length < 3) return [];" },
  { name: "the share is rounded to the nearest 1/64, as coarse as the old grid", file: module_,
    from: "  return Math.min(1, shared / Math.min(a.area, b.area));", to: "  return Math.round(Math.min(1, shared / Math.min(a.area, b.area)) * 64) / 64;" },

  // ---- new with the review fixes ----
  { name: "an area that cannot be measured is silently left out of the scan (the hold is removed)", file: items,
    from: "      } catch {\n        issues.push({\n          entityKind: \"area\", itemId, sheet, measurementCount: 1,", to: "      } catch {\n        void ({\n          entityKind: \"area\", itemId, sheet, measurementCount: 1," },
  { name: "the clip is outside the fail-closed path: an exception escapes", file: items,
    from: "          try {\n            share = coverShare(a.prepared!, b.prepared!);\n          } catch {", to: "          {\n            share = coverShare(a.prepared!, b.prepared!);\n          } if (false) {" },
  { name: "a pair whose clip fails is dropped without a hold", file: items,
    from: "            shares.set(shareKey(a, b), null);\n            issues.push({\n              entityKind: \"area\", itemId, sheet, measurementCount: 2,", to: "            shares.set(shareKey(a, b), null);\n            void ({\n              entityKind: \"area\", itemId, sheet, measurementCount: 2," },
  { name: "there is no calculation budget", file: items,
    from: "          if (visits > remainingVisits) { scanExceeded = true; break; }\n", to: "" },
  { name: "the calculation budget is never used up", file: items,
    from: "          remainingVisits -= visits;\n", to: "" },
  { name: "the calculation budget is a hundred times larger", file: items,
    from: "const MAX_AREA_EDGE_PAIR_VISITS_PER_GROUP = 150_000;", to: "const MAX_AREA_EDGE_PAIR_VISITS_PER_GROUP = 15_000_000;" },
  { name: "an area's edge count is taken as one", file: module_,
    from: "edges: outline.length + holes.reduce((count, hole) => count + hole[0].length, 0) };", to: "edges: 1 };" },
  { name: "areas whose bounding boxes do not overlap use up the budget (they are clipped)", file: module_,
    from: "  return !(a.box[2] <= b.box[0] || b.box[2] <= a.box[0] || a.box[3] <= b.box[1] || b.box[3] <= a.box[1]);", to: "  return true;" },
  { name: "a group over its budget still reports the pairs it found, and carries decisions", file: items,
    from: "        entityKeys: ordered.map(({ measurement }) => overlapEntityKey(\"area\", measurement.entityId)),\n      });\n      continue;\n    }", to: "        entityKeys: ordered.map(({ measurement }) => overlapEntityKey(\"area\", measurement.entityId)),\n      });\n    }" },
  { name: "a saved Exclude on a pair that is not detected stops applying (nothing is carried)", file: items,
    from: "    for (const review of job.takeoffOverlapReviews ?? []) {\n      if (review.decision === \"include-both\"", to: "    for (const review of [] as typeof job.takeoffOverlapReviews & object[]) {\n      if (review.decision === \"include-both\"" },
  { name: "a saved 'both are distinct' is carried as well", file: items,
    from: "      if (review.decision === \"include-both\" || review.left.entityType", to: "      if (review.left.entityType" },
  { name: "a carried decision survives an edited outline", file: items,
    from: "      if (!sameReviewScope(review, pair) || pairs.some((existing) => existing.id === pair.id)) continue;", to: "      if (pairs.some((existing) => existing.id === pair.id)) continue;" },
  { name: "a carried pair is listed without the share measured now", file: items,
    from: "      pairs.push({ ...pair, decision: review.decision, share: share ?? coverShare(a.prepared!, b.prepared!) });", to: "      pairs.push({ ...pair, decision: review.decision });" },
  { name: "the evidence CSV calls an area scan issue a line scan", file: items,
    from: "issue.entityKind === \"area\" ? \"Duplicate area scan incomplete\" : ", to: "" },
  { name: "the evidence CSV says an area scan issue holds source-linked lines", file: items,
    from: "issue.entityKind === \"area\" ? \"source-linked areas held\" : \"source-linked lines held\"", to: "\"source-linked lines held\"" },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test or a file that cannot be loaded, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const notOk = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const failed = [...new Set(notOk.filter((name) => !/\.test\.ts$/.test(name) && !/^T-08 /.test(name)))];
  const fileFailed = notOk.some((name) => /\.test\.ts$/.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed, fileFailed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0 || !(baseline.pass > 0)) throw new Error("the suites must be green before the red runs");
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
    const caught = run.failed.length > 0 || run.fileFailed;
    results.push({ mutation: m.name, file: m.file, caught, ...run });
    console.log(`${caught ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!caught) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
