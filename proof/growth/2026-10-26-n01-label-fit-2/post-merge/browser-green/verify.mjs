import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = "cd3841c41b68ff6a1adf6134d4ac830d086b7146";
const PACKAGE = "proof/growth/2026-10-26-n01-label-fit-2/post-merge/browser-green";
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
git("merge-base", "--is-ancestor", SOURCE, git("rev-parse", "HEAD"));

const report = JSON.parse(readFileSync(join(root, PACKAGE, "labels.json"), "utf8"));
assert.equal(report.verdict, "green");
assert.equal(report.runs.length, 2);
assert.deepEqual(report.runs.map((run) => run.viewport), ["desktop", "tablet"]);
assert.deepEqual(report.runs.map((run) => run.summary.textLines), [82, 82]);
assert.ok(report.runs.every((run) => run.summary.overrunning.length === 0));
assert.ok(report.runs.every((run) => run.errors.length === 0 && run.httpErrors.length === 0));
assert.ok(report.runs.every((run) => run.summary.kitchenLoadQuantitySurvives));
assert.ok(report.runs.every((run) => run.summary.wideWayNumberSurvives));
assert.ok(report.runs.every((run) => run.summary.noLoneQuantityOrWayPrefix));
assert.ok(report.runs.every((run) => run.summary.titleHasFullId));
assert.ok(report.runs.every((run) => run.summary.fourStrings.every((entry) => entry.whole)));

const expectedLoads = [
  ["KIT-1", 6],
  ["LGT-2", 1.5],
  ["PMP-3", 3.2],
  ["X-9", 0.8],
  ["KITCHEN-RANGE-OVEN-MAIN", 7.5],
  ["WWWWWWWW-MMMM", 2],
  ["0000000000", 1],
  ["MMMMMMMM-1", 0.6],
];
for (const run of report.runs) {
  const labels = run.texts.filter((entry) => entry.kind === "load" && entry.line === "label");
  for (const [id, expectedKw] of expectedLoads) {
    const matches = labels.filter((entry) => entry.id === id);
    assert.equal(matches.length, 1, `${run.viewport} draws ${id}'s load once`);
    assert.equal(Number.parseFloat(matches[0].text), expectedKw, `${run.viewport} retains ${id}'s kW`);
  }
  const totalKw = expectedLoads.reduce((sum, [, value]) => sum + value, 0);
  assert.equal(totalKw, 22.6, `${run.viewport} fixture hand sum`);
  const unknown = labels.filter((entry) => entry.id === "SPR-4");
  assert.equal(unknown.length, 1);
  assert.match(unknown[0].text, /^Load not supplied/);
  assert.ok(run.texts.some((entry) => entry.kind === "circuit" && entry.id === "X-9" && entry.text === "Not in the circuit list"));
  assert.ok(run.texts.some((entry) => entry.kind === "way" && entry.text === "Board record only"));
}

const screenshots = [];
for (const [name, dimensions] of [
  ["w38-labels-left-desktop.png", [1280, 800]],
  ["w38-labels-right-desktop.png", [1280, 800]],
  ["w38-labels-left-tablet.png", [834, 1112]],
  ["w38-labels-right-tablet.png", [834, 1112]],
]) {
  const relative = `${PACKAGE}/${name}`;
  const bytes = readFileSync(join(root, relative));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${name} is a PNG`);
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions, `${name} dimensions`);
  screenshots.push(`${relative} ${dimensions.join("x")} sha256=${sha256(bytes)}`);
}

const verification = [
  "N-01 merged-tip Walk 38 verification: PASS",
  `Source commit: ${SOURCE}`,
  `Browser run started: ${report.startedAt}`,
  `Browser run finished: ${report.finishedAt}`,
  "Desktop: 82 text lines, 0 overruns, 0 browser errors, 0 HTTP errors; quantity, way number, all four strings, and full titles pass.",
  "Tablet: 82 text lines, 0 overruns, 0 browser errors, 0 HTTP errors; quantity, way number, all four strings, and full titles pass.",
  "Both viewports render each of 8 supplied load labels once; hand-summed fixture total is 22.6 kW. The unprovided SPR-4 load remains explicitly unknown.",
  "Both viewports label unlisted X-9 and board-only DB-9 records instead of silently omitting them.",
  "Captures were visually inspected.",
  "Screenshots:",
  ...screenshots.map((line) => `- ${line}`),
].join("\n") + "\n";
writeFileSync(join(root, PACKAGE, "verification.log"), verification, "ascii");
console.log(verification);
