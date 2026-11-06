// T-05 (2026-11-06): deliberate breaks of the new code, one at a time. Each break edits one source file with a plain string replacement
// (no regular expressions), runs the new suite, records which tests fail, and puts the file back byte for byte (the SHA-256 of the
// file before and after is compared). Every break must turn at least one test red; the exact tests are listed.
//
//   node unit/red-mutations.mjs [out.json]
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const BASIS = "src/studio/architect/designQuantityBasis.ts";
const TABLES = "src/studio/architect/designTables.ts";
const SUITE = "src/studio/architect/designQuantityBasis.test.ts";
const sha = (text) => createHash("sha256").update(text).digest("hex");

const BREAKS = [
  { id: "A", file: BASIS, what: "a roof covering is described as a flat slab's plan area", from: "? `roof surface at ${pitch}, flat, so equal to the plan area (this is the quantity)`\n        : `sloped roof surface at ${pitch} (this is the quantity; the plan area is smaller and is not the quantity)`,", to: "? `plan area of a flat slab (the slab has no slope, so this is also its surface)`\n        : `plan area of a flat slab (the slab has no slope, so this is also its surface)`," },
  { id: "B", file: BASIS, what: "the roof's plan area is given as its sloped surface", from: "planAreaM2: surface.projectedAreaM2,", to: "planAreaM2: surface.slopedAreaM2," },
  { id: "C", file: BASIS, what: "a roof with edges at different pitches states only its lowest pitch", from: "surface.minPitchDeg === surface.maxPitchDeg ? `${degrees(surface.minPitchDeg)} deg pitch` : `${degrees(surface.minPitchDeg)} to ${degrees(surface.maxPitchDeg)} deg pitch`;", to: "true ? `${degrees(surface.minPitchDeg)} deg pitch` : `${degrees(surface.minPitchDeg)} to ${degrees(surface.maxPitchDeg)} deg pitch`;" },
  { id: "D", file: BASIS, what: "a flat roof is described as a pitched one with a smaller plan area", from: "const flat = Math.abs(surface.slopedAreaM2 - surface.projectedAreaM2) < 1e-9;", to: "const flat = false;" },
  { id: "E", file: BASIS, what: "a wall's area is described as a roof surface", from: "? { text: \"wall face, net of openings (a vertical surface)\", planAreaM2: null }", to: "? { text: \"sloped roof surface (this is the quantity)\", planAreaM2: null }" },
  { id: "F", file: BASIS, what: "a roof trim's area is described as the sloped roof surface", from: "? { text: \"trim face area from the authored profile (not the roof surface)\", planAreaM2: null }", to: "? { text: \"sloped roof surface (this is the quantity)\", planAreaM2: null }" },
  { id: "G", file: BASIS, what: "a row whose element is missing from the design says nothing instead of that it is not established (roof case)", from: "if (!roof) return { text: \"basis not established\", planAreaM2: null };", to: "if (!roof) return { text: \"\", planAreaM2: null };" },
  { id: "H", file: BASIS, what: "a slab's plan area is given as zero", from: "planAreaM2: area(slab.points) / 1e6 };", to: "planAreaM2: 0 };" },
  { id: "I", file: TABLES, what: "the export drops the two new columns (the table is the previous one)", from: "      { header: \"Area basis\", type: \"text\" }, { header: \"Plan (projected) area\", type: \"number\", unit: \"m2\" },\n", to: "" , also: [{ from: "r.supplierReference, r.rateRevision, basis.text, basis.planAreaM2];", to: "r.supplierReference, r.rateRevision];" }] },
  { id: "J", file: TABLES, what: "the export writes the basis text but leaves the plan area empty", from: "r.rateRevision, basis.text, basis.planAreaM2];", to: "r.rateRevision, basis.text, null];" },
  { id: "K", file: TABLES, what: "the export writes the plan area but leaves the basis text empty", from: "r.rateRevision, basis.text, basis.planAreaM2];", to: "r.rateRevision, \"\", basis.planAreaM2];" },
];

const runSuite = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test-reporter=spec", "--test", SUITE], { cwd: root, encoding: "utf8" });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const CROSS = String.fromCharCode(0x2716), INFO = String.fromCharCode(0x2139);
  const failed = [...out.matchAll(new RegExp("^\\s*" + CROSS + " (T-05: .+?) \\(\\d", "gm"))].map((m) => m[1]);
  const unique = [...new Set(failed)];
  const tests = Number((out.match(new RegExp(INFO + " tests (\\d+)")) ?? [])[1] ?? 0), pass = Number((out.match(new RegExp(INFO + " pass (\\d+)")) ?? [])[1] ?? 0);
  return { status: r.status, tests, pass, failed: unique };
};

const results = [];
const before = Object.fromEntries([BASIS, TABLES].map((f) => [f, readFileSync(join(root, f), "utf8")]));
const baseline = runSuite();
console.log(`baseline: ${baseline.pass}/${baseline.tests} pass`);
if (baseline.status !== 0) { console.error("the suite is not green before the breaks"); process.exit(1); }
let allRed = true;
for (const b of BREAKS) {
  const path = join(root, b.file);
  const original = readFileSync(path, "utf8");
  if (!original.includes(b.from)) { console.error(`break ${b.id}: the text to replace is not in ${b.file}`); allRed = false; results.push({ id: b.id, what: b.what, error: "text not found" }); continue; }
  let broken = original.replace(b.from, b.to);
  for (const extra of b.also ?? []) { if (!broken.includes(extra.from)) throw new Error(`break ${b.id}: extra text not found`); broken = broken.replace(extra.from, extra.to); }
  if (broken === original) throw new Error(`break ${b.id} changed nothing`);
  let run;
  try { writeFileSync(path, broken); run = runSuite(); } finally { writeFileSync(path, original); }
  const restored = readFileSync(path, "utf8") === original && sha(readFileSync(path, "utf8")) === sha(before[b.file]);
  const red = run.status !== 0 && run.failed.length > 0;
  if (!red || !restored) allRed = false;
  console.log(`break ${b.id} (${b.what}): ${red ? "RED" : "STILL GREEN"}; ${run.failed.length} test(s) fail; restored ${restored}`);
  for (const name of run.failed) console.log("    - " + name);
  results.push({ id: b.id, file: b.file, what: b.what, red, restored, failedTests: run.failed, pass: run.pass, tests: run.tests });
}
const after = Object.fromEntries([BASIS, TABLES].map((f) => [f, sha(readFileSync(join(root, f), "utf8"))]));
const identical = [BASIS, TABLES].every((f) => after[f] === sha(before[f]));
const gitDiff = execFileSync("git", ["status", "--porcelain", "--", BASIS, TABLES], { cwd: root, encoding: "utf8" }).trim();
const final = runSuite();
console.log(`after the breaks: sources identical to before: ${identical}; suite ${final.pass}/${final.tests} pass`);
const out = { schema: "xray.t05.design-basis-unit-breaks/v1", head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), baseline, breaks: results, sourcesRestoredByteForByte: identical, gitStatusOfTheTwoFiles: gitDiff, afterSuite: final, allBreaksRed: allRed };
const target = process.argv[2];
if (target) writeFileSync(target, JSON.stringify(out, null, 2) + "\n");
process.exit(allRed && identical && final.status === 0 ? 0 : 1);
