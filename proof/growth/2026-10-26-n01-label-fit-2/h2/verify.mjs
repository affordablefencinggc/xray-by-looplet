import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const REVIEW = "604b4e92ebdd075db76a9542b5678d9f5f2b589c";
const H0 = "7a76800d13ca8618450fbcad2ef1acc45f698753";
const REVIEW_CORRECTION = "e04d58df5988a6dfd9f0231fb90c878d4a22bda1";
const H1 = "8e7f8b72bb87730a746716358a91ddc3105b30a0";
const BASELINE = "819f79558d740ca03122a06b36583f60bdcfac9c";
const PACKAGE = "proof/growth/2026-10-26-n01-label-fit-2";
const RED = `${PACKAGE}/h0/browser-red-verified/labels.json`;
const GREEN = `${PACKAGE}/h1/browser-green-verified/labels.json`;
const CHECKLIST = "PROFESSIONAL-A-Z-CHECKLIST.md";
const TOPIC = "codex-work/TOPIC-2-electrical.md";
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const readAt = (revision, path) => git("show", `${revision}:${path}`);
const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

for (const revision of [REVIEW, H0, REVIEW_CORRECTION, H1, BASELINE]) git("cat-file", "-e", `${revision}^{commit}`);
for (const [ancestor, descendant] of [[REVIEW, H0], [H0, REVIEW_CORRECTION], [REVIEW_CORRECTION, H1]]) {
  git("merge-base", "--is-ancestor", ancestor, descendant);
}
assert.equal(git("branch", "--show-current"), "feature/electrical-n01-label-fit-2");
git("merge-base", "--is-ancestor", H1, git("rev-parse", "HEAD"));

const red = JSON.parse(readAt(H1, RED));
const green = JSON.parse(readAt(H1, GREEN));
assert.equal(red.verdict, "expected-red");
assert.equal(green.verdict, "green");
assert.equal(red.runs.length, 2);
assert.equal(green.runs.length, 2);
assert.deepEqual(red.runs.map(run => run.summary.textLines), [82, 82]);
assert.deepEqual(green.runs.map(run => run.summary.textLines), [82, 82]);
assert.equal(red.runs.reduce((sum, run) => sum + run.summary.overrunning.length, 0), 22);
assert.equal(green.runs.reduce((sum, run) => sum + run.summary.overrunning.length, 0), 0);
assert.ok(red.runs.every(run => run.errors.length === 0 && run.httpErrors.length === 0));
assert.ok(green.runs.every(run => run.errors.length === 0 && run.httpErrors.length === 0));
assert.ok(green.runs.every(run => run.summary.kitchenLoadQuantitySurvives));
assert.ok(green.runs.every(run => run.summary.wideWayNumberSurvives));
assert.ok(green.runs.every(run => run.summary.noLoneQuantityOrWayPrefix));
assert.ok(green.runs.every(run => run.summary.titleHasFullId));
assert.ok(green.runs.every(run => run.summary.fourStrings.every(entry => entry.whole)));

const focused = readAt(H0, `${PACKAGE}/h0/green-focused-tests-final.log`);
assert.match(focused, /tests 14[\s\S]*pass 14[\s\S]*fail 0/);
assert.match(focused, /N-01 uses SVG textLength as the last clamp/);
const redFocused = readAt(H0, `${PACKAGE}/h0/red-focused-tests-final.log`);
assert.match(redFocused, /tests 14[\s\S]*pass 11[\s\S]*fail 3/);
const topic = readAt(REVIEW_CORRECTION, TOPIC);
assert.match(topic, /diagram is drafted from typed and CSV-imported records/);
assert.doesNotMatch(topic, /no diagram is drawn/);
const checklist = readAt(H1, CHECKLIST);
const n01Row = checklist.split(/\r?\n/).find(line => line.startsWith("- [ ] **N-01"));
assert.ok(n01Row, "N-01 remains unchecked");
assert.match(n01Row, /State: partial/);

const screenshots = [];
for (const [runName, viewport, dimensions] of [
  ["h0/browser-red-verified", "desktop", [1280, 800]],
  ["h0/browser-red-verified", "tablet", [834, 1112]],
  ["h1/browser-green-verified", "desktop", [1280, 800]],
  ["h1/browser-green-verified", "tablet", [834, 1112]],
]) {
  for (const side of ["left", "right"]) {
    const relative = `${PACKAGE}/${runName}/w38-labels-${side}-${viewport}.png`;
    const bytes = readFileSync(join(root, relative));
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relative} is a PNG`);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    assert.deepEqual([width, height], dimensions, `${relative} dimensions`);
    screenshots.push(`${relative} ${width}x${height} sha256=${sha256(bytes)}`);
  }
}

const h0Code = readAt(H0, "src/studio/industries/electrical/singleLineDiagram.ts");
assert.match(h0Code, /SVG_GLYPH_ADVANCE_1000/);
assert.match(h0Code, /lengthAdjust="spacingAndGlyphs"/);
const report = [
  "N-01 H2 verification: PASS",
  `Review: ${REVIEW}`,
  `H0: ${H0}`,
  `Review correction: ${REVIEW_CORRECTION}`,
  `H1: ${H1}`,
  `Baseline: ${BASELINE}`,
  "Baseline Walk 38: 82 lines per viewport, 22 text-area overruns, zero browser and HTTP errors.",
  "Green Walk 38: 82 lines per viewport, 0 text-area overruns across 164 measurements, zero browser and HTTP errors.",
  "Focused tests: baseline 11 pass / 3 fail; H0 14 pass / 0 fail, including textLength clamp.",
  "Register: N-01 remains partial and unchecked.",
  "Screenshots:",
  ...screenshots.map(path => `- ${path}`),
  `Verified at ${new Date().toISOString()}`,
].join("\n") + "\n";
const destination = join(root, PACKAGE, "h2", "verification.log");
mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, report, "ascii");
console.log(report);
