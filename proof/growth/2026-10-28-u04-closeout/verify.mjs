import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(packageDir, "..", "..", "..");
const codePin = "6fa7908016ad2228d15cf5cbebb8e3c436fe5ec4";
const expectedPlanSha = "5f727dc0a296d8c277248803e466cfd1ad01c7ae6ee53d82dba3d6d436788eb3";
const expectedModelSha = "a0f9599211ab89e0f1f48b09e3b97965285ae8d91c9a91c45b75187cc3290dd5";
const expectedInjectSha = "1f71253a71afe5f00bb7d664ecbefafc774698d5cad853b259b522eecc05cc89";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (relative) => JSON.parse(readFileSync(join(packageDir, relative), "utf8"));
const readRepoBytes = (relative) => readFileSync(join(repoRoot, relative));
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const isAncestor = (ancestor, descendant) => {
  try { execFileSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd: repoRoot, stdio: "ignore" }); return true; }
  catch { return false; }
};

assert.equal(digest(readRepoBytes("proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf")), expectedPlanSha, "synthetic PDF fixture hash");
assert.equal(digest(readRepoBytes("public/models/ruffles/source-building.json")), expectedModelSha, "bundled model fixture was not edited");
assert.ok(isAncestor(codePin, git(["rev-parse", "HEAD"])), "tested code pin is an ancestor of this proof");
const h1 = git(["log", "--all", "-1", "--format=%H", "--grep=# checkpoint: U-04-h1"]);
assert.match(h1, /^[a-f0-9]{40}$/, "U-04 H1 checkpoint exists");
assert.ok(isAncestor(h1, git(["rev-parse", "HEAD"])), "U-04 H1 is an ancestor of the current proof head");
assert.ok(isAncestor(codePin, h1), "tested code pin is an ancestor of U-04 H1");

const verifyScreenshotSet = (report, expectedCount, label) => {
  assert.equal(report.screenshots.length, expectedCount, `${label} screenshot count`);
  for (const item of report.screenshots) {
    const bytes = readFileSync(join(packageDir, item.file));
    assert.equal(bytes.length, item.bytes, `${label}: ${item.file} byte count`);
    assert.equal(digest(bytes), item.sha256, `${label}: ${item.file} hash`);
    assert.equal(bytes.toString("ascii", 1, 4), "PNG", `${label}: ${item.file} PNG signature`);
    assert.equal(bytes.readUInt32BE(16), item.viewport.width, `${label}: ${item.file} width`);
    assert.equal(bytes.readUInt32BE(20), item.viewport.height, `${label}: ${item.file} height`);
  }
};
const checkSourcePin = (report, label, expectedCleanPaths) => {
  assert.equal(report.source.commit, codePin, `${label} code pin`);
  assert.equal(report.source.changes, "", `${label} exercised application source stayed clean`);
  assert.ok(Array.isArray(expectedCleanPaths));
};

const green = readJson("browser/u04-heavy-plan-budget.json");
assert.equal(green.schema, "xray.u04.heavy-plan-budget/v1");
assert.equal(green.result, "PASS");
assert.deepEqual(green.browserErrors, []);
assert.equal(green.fixtures.heavyPdf.sha256, expectedPlanSha);
checkSourcePin(green, "green heavy-plan run", ["src/studio/DocumentPreview.tsx"]);
assert.equal(green.runs.length, 2);
assert.equal(green.measurements.length, 2);
for (const measurement of green.measurements) {
  assert.equal(measurement.budgetChecks.length, 7);
  assert.ok(measurement.budgetChecks.every((check) => check.pass), `${measurement.viewport} green budget checks`);
  assert.ok(Math.abs(measurement.runLengthM - 10) <= 0.5, `${measurement.viewport} scale-derived known run`);
}
verifyScreenshotSet(green, 6, "green heavy-plan run");

const red = readJson("browser/u04-heavy-plan-budget-expected-red.json");
assert.equal(red.schema, "xray.u04.heavy-plan-budget/v1");
assert.equal(red.result, "EXPECTED-RED");
assert.equal(red.expectation, "expected-red");
assert.equal(red.budget.openToRegisteredMs, 150);
assert.equal(red.budget.firstPageReadyMs, 150);
assert.deepEqual(red.browserErrors, []);
assert.equal(red.fixtures.heavyPdf.sha256, expectedPlanSha);
checkSourcePin(red, "expected-red heavy-plan run", ["src/studio/DocumentPreview.tsx"]);
const expectedRedChecks = ["first page ready", "slowest next page", "median next page", "slowest zoom step", "slowest calibrate or measure action"];
assert.equal(red.measurements.length, 2);
for (const measurement of red.measurements) {
  const failed = measurement.budgetChecks.filter((check) => !check.pass).map((check) => check.name).sort();
  assert.deepEqual(failed, [...expectedRedChecks].sort(), `${measurement.viewport} expected-red checks`);
}
verifyScreenshotSet(red, 6, "expected-red heavy-plan run");

const model = readJson("browser/u04-heavy-model-navigation.json");
assert.equal(model.schema, "xray.u04.heavy-model-navigation/v1");
assert.equal(model.result, "PASS");
assert.deepEqual(model.browserErrors, []);
assert.equal(model.fixture.sourceSha256, expectedModelSha);
assert.equal(model.fixture.originalObjects, 272);
assert.equal(model.fixture.addedSyntheticObjects, 908);
assert.equal(model.fixture.objects, 1180);
assert.equal(model.budget.navigationActionMaxMs, 3000);
assert.equal(model.budget.status, "local proof threshold, not an agreed product target");
checkSourcePin(model, "heavy-model navigation run", ["src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx"]);
assert.equal(model.runs.length, 2);
for (const run of model.runs) {
  assert.equal(run.objectCount, 1180);
  assert.equal(run.checks.length, 10);
  assert.ok(run.checks.every((check) => check.pass), `${run.viewport.width}x${run.viewport.height} model checks`);
  for (const action of ["orbit-pointer-drag", "pan-pointer-drag", "wheel-zoom-in-and-out", "fit-after-navigation"]) {
    assert.ok(run.timingsMs[action] < 3000, `${action} under local action threshold`);
  }
}
verifyScreenshotSet(model, 6, "heavy-model navigation run");

const audit = readJson("inspection/multi-view-audit/report.json");
assert.equal(audit.schema, "xray.u04.multi-view-audit/v1");
assert.equal(audit.result, "PARTIAL_DEVICE_FRAME_SESSION_LOCK");
assert.equal(audit.injectSha256, expectedInjectSha);
assert.equal(audit.views.desktop.applicationWorkspaceVisible, true);
assert.deepEqual(audit.views.desktop.viewport, { width: 1280, height: 800 });
assert.deepEqual(audit.views.phone.viewport, { width: 390, height: 844 });
assert.deepEqual(audit.views.tablet.viewport, { width: 820, height: 1180 });
for (const name of ["phone", "tablet"]) {
  assert.equal(audit.views[name].sessionLockVisible, true, `${name} frame lock state`);
  assert.equal(audit.views[name].applicationWorkspaceVisible, false, `${name} workspace visibility is not claimed`);
  assert.match(audit.views[name].visibleText, /Project is currently open in another window \(Read-Only Mode\)/);
  assert.match(audit.views[name].lookOnlyNote, /left untouched/);
}
assert.deepEqual(audit.browserErrors, []);
assert.ok(audit.httpErrors.some((error) => error.status === 404 && error.url.endsWith("/api/auth/get-session")));
const auditScreenshots = [audit.views.desktop, audit.views.phone, audit.views.tablet];
for (const [index, view] of auditScreenshots.entries()) {
  const bytes = readFileSync(join(packageDir, view.screenshot));
  assert.equal(bytes.length, view.bytes, `multi-view screenshot ${index + 1} byte count`);
  assert.equal(digest(bytes), view.sha256, `multi-view screenshot ${index + 1} hash`);
  assert.equal(bytes.readUInt32BE(16), 1280, `multi-view screenshot ${index + 1} full-window width`);
  assert.equal(bytes.readUInt32BE(20), 800, `multi-view screenshot ${index + 1} full-window height`);
}

const contactSheets = [
  "inspection/final/u04-plan-green-desktop.png",
  "inspection/final/u04-plan-green-tablet.png",
  "inspection/final/u04-plan-red-desktop.png",
  "inspection/final/u04-plan-red-tablet.png",
  "inspection/final/u04-model-desktop.png",
  "inspection/final/u04-model-tablet.png",
];
for (const path of contactSheets) assert.ok(existsSync(join(packageDir, path)), `inspected contact sheet exists: ${path}`);
const expiryLog = readFileSync(join(packageDir, "steps/proof-expiry.log"), "utf8");
assert.match(expiryLog, /U-04\s+fresh\s+/);
assert.match(expiryLog, /R-01\s+expired\s+/);
assert.match(expiryLog, /R-02\s+expired\s+/);
assert.match(expiryLog, /exit_code=1/);
assert.ok(isAncestor("35490f9413a90c35dd5d1532e75a48c00de17815", git(["rev-parse", "HEAD"])), "R-01 current-reproof H1 remains in this branch");
assert.ok(isAncestor("e776796f4b7a448e854a2362dc7b08c0ce915768", git(["rev-parse", "HEAD"])), "R-02 current-reproof H1 remains in this branch");

console.log(`U-04 verifier PASS: code ${codePin}; H1 ${h1}; green/red/model journeys checked; 18 captures hashed; multi-view limitation recorded`);
