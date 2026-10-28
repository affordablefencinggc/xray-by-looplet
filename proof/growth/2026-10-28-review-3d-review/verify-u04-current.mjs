import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(packageDir, "..", "..", "..");
const manifest = JSON.parse(readFileSync(join(packageDir, "h1-current-u04.json"), "utf8"));
const codePin = "012c405c0126b4b448a2b15796021000493726cd";
const h1Commit = "89a0e4a2";
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const isAncestor = (ancestor, descendant) => execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: repoRoot, stdio: "ignore" });
const readJson = (path) => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const head = git(["rev-parse", "HEAD"]);

isAncestor(h1Commit, head);
isAncestor(codePin, head);
isAncestor(manifest.observedHead, head);
assert.deepEqual(manifest.h0, [codePin]);
assert.equal(manifest.schema, "xray.topic3-h1-current-u04/v1");
assert.deepEqual(manifest.rows, ["U-04"]);
assert.equal(manifest.applicationCodePin, codePin);
assert.equal(manifest.branch, "feature/review-issues");
assert.equal(git(["diff", "--name-only", codePin, head, "--", ...manifest.applicationSourcePaths]), "", "U-04 application paths unchanged after the code pin");
assert.deepEqual(manifest.summary.viewports, ["desktop-1280x800", "tablet-834x1112"]);
assert.deepEqual(manifest.summary.model, { objects: 1180, result: "PASS", captures: 6 });
assert.deepEqual(manifest.summary.plan, { pages: 13, lineSegmentsPerPage: 3200, green: "PASS", expectedRed: "EXPECTED-RED", captures: 12 });
assert.equal(manifest.files.filter((file) => file.dimensions).length, 18);

for (const file of manifest.files) {
  const bytes = readFileSync(join(repoRoot, file.path));
  assert.equal(bytes.length, file.bytes, `${file.path} byte count`);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, `${file.path} SHA-256`);
  if (file.dimensions) {
    assert.equal(bytes.readUInt32BE(0), 0x89504e47, `${file.path} PNG signature`);
    assert.equal(bytes.readUInt32BE(16), file.dimensions.width, `${file.path} width`);
    assert.equal(bytes.readUInt32BE(20), file.dimensions.height, `${file.path} height`);
  }
  execFileSync("git", ["ls-files", "--error-unmatch", file.path], { cwd: repoRoot, stdio: "ignore" });
}

const browserDir = "proof/growth/2026-10-28-review-3d-review/browser";
const model = readJson(`${browserDir}/u04-heavy-model-navigation.json`);
const planGreen = readJson(`${browserDir}/u04-heavy-plan-budget.json`);
const planRed = readJson(`${browserDir}/u04-heavy-plan-budget-expected-red.json`);
assert.equal(model.source.commit, codePin);
assert.equal(model.result, "PASS");
assert.equal(model.browserErrors.length, 0);
assert.equal(model.fixture.sourcePath, "public/models/ruffles/source-building.json");
assert.equal(model.fixture.sourceSha256, "a0f9599211ab89e0f1f48b09e3b97965285ae8d91c9a91c45b75187cc3290dd5");
assert.equal(model.fixture.originalObjects, 272);
assert.equal(model.fixture.addedSyntheticObjects, 908);
assert.equal(model.fixture.objects, 1180);
assert.equal(model.runs.length, 2);
assert.ok(model.runs.every((run) => run.objectCount === 1180 && run.checks.every((check) => check.pass)));
assert.ok(model.screenshots.every((shot) => [1280, 834].includes(shot.viewport.width)));

for (const report of [planGreen, planRed]) {
  assert.equal(report.source.commit, codePin);
  assert.equal(report.runs.length, 2);
  assert.deepEqual(report.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
  assert.equal(report.browserErrors.length, 0);
  assert.equal(report.screenshots.length, 6);
  assert.equal(report.fixtures.heavyPdf.path, "proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf");
  assert.equal(report.fixtures.heavyPdf.sha256, "5f727dc0a296d8c277248803e466cfd1ad01c7ae6ee53d82dba3d6d436788eb3");
  assert.ok(report.measurements.every((measurement) => ["desktop-1280x800", "tablet-834x1112"].includes(measurement.viewport)));
}
assert.equal(planGreen.result, "PASS");
assert.ok(planGreen.measurements.every((measurement) => measurement.budgetChecks.every((check) => check.pass)));
assert.equal(planRed.result, "EXPECTED-RED");
assert.ok(planRed.measurements.every((measurement) => measurement.budgetChecks.some((check) => !check.pass)), "tight local-budget run fails in both viewports");

const mva = readJson("proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/report.json");
assert.equal(mva.result, "PARTIAL_DEVICE_FRAME_SESSION_LOCK");
assert.equal(mva.views.desktop.status, "checked");
assert.equal(mva.views.phone.status, "checked-read-only-session-lock");
assert.equal(mva.views.tablet.status, "checked-read-only-session-lock");
assert.match(mva.views.phone.lookOnlyNote, /left untouched/);
assert.match(mva.views.tablet.lookOnlyNote, /left untouched/);
assert.equal(mva.browserErrors.length, 0);
assert.ok(mva.httpErrors.some((error) => error.status === 404 && error.url.endsWith("/api/auth/get-session")));
const priorPinRed = readFileSync(join(packageDir, "h0", "u04-h2-legacy-pin-ancestry-red.log"), "utf8");
assert.match(priorPinRed, /6fa790a7a8b6214c926d5efb7918a62e798c8156/);
for (const view of Object.values(mva.views)) {
  const file = manifest.files.find((entry) => entry.path.endsWith(view.screenshot));
  assert.ok(file, `MVA screenshot is hash-pinned: ${view.screenshot}`);
  const bytes = readFileSync(join(repoRoot, file.path));
  assert.equal(bytes.readUInt32BE(16), view.width);
  assert.equal(bytes.readUInt32BE(20), view.height);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), view.sha256);
}

const log = [
  "PASS U-04 H2 current-source evidence verification",
  `H1 commit ${h1Commit}`,
  `application code pin ${codePin}; unchanged through HEAD ${head}`,
  "synthetic model: 1,180 runtime objects; all checks pass at desktop and tablet; bundled 272-object source hash is unchanged",
  "synthetic 13-page plan: green budgets pass and deliberately tight local expected-red budget fails at both viewports",
  "verified all manifest hashes, 18 browser PNG dimensions, and the PDF fixture hash",
  "multi-view audit: desktop checked; phone/tablet frames show read-only session lock; one auth-session HTTP 404 was recorded",
  "an earlier H2 attempt rejected a detached historical proof reference; corrected H0 to the current code pin and preserved the red log",
  "synthetic fixture results do not establish real-project performance or hardware guarantees",
].join("\n") + "\n";
writeFileSync(join(packageDir, "h2-current-u04.log"), log, "ascii");
process.stdout.write(log);
