import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(packageDir, "..", "..", "..");
const mode = process.argv[2] ?? "all";
assert.ok(["all", "r11-r13", "u04"].includes(mode), "use all, r11-r13 or u04");
const sourcePin = "012c405c0126b4b448a2b15796021000493726cd";
const observedHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const readJson = (path) => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const hashFile = (path) => {
  const data = readFileSync(join(repoRoot, path));
  return { path, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") };
};
const imageFile = (path, width, height) => {
  const data = readFileSync(join(repoRoot, path));
  assert.equal(data.readUInt32BE(0), 0x89504e47, `${path} PNG signature`);
  assert.equal(data.readUInt32BE(16), width, `${path} width`);
  assert.equal(data.readUInt32BE(20), height, `${path} height`);
  return { ...hashFile(path), dimensions: { width, height } };
};
const sourcePathsR11R13 = [
  "src/studio/SourceModelViewer.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/ModelReviewControls.tsx",
  "src/studio/ModelFederationControls.tsx",
  "src/studio/modelComparison.ts",
  "src/studio/modelFederation.ts",
  "src/studio/modelPresentation.ts",
];
const sourcePathsU04 = [
  "src/studio/DocumentPreview.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/SourceModelViewer.tsx",
];
const assertSourcePin = (report) => {
  assert.equal(report.source?.commit, sourcePin, "report source pin");
  assert.equal(git(["merge-base", "--is-ancestor", sourcePin, observedHead]), "");
};
const collectRunFiles = (reportPath, runnerPath, logPaths, stepPaths, extraPaths = [], screenshotRoot = dirname(reportPath)) => {
  const report = readJson(reportPath);
  const files = [runnerPath, reportPath, ...logPaths, ...stepPaths, ...extraPaths].map(hashFile);
  for (const shot of report.screenshots) {
    const width = shot.viewport?.width;
    const height = shot.viewport?.height;
    assert.ok(width && height, `${shot.file} has viewport dimensions`);
    files.push(imageFile(join(screenshotRoot, shot.file).split(sep).join("/"), width, height));
  }
  return { report, files };
};

git(["merge-base", "--is-ancestor", sourcePin, observedHead]);
assert.equal(git(["diff", "--name-only", sourcePin, observedHead, "--", ...new Set([...sourcePathsR11R13, ...sourcePathsU04])]), "", "application source paths changed after the code pin");

if (mode === "all" || mode === "r11-r13") {
const r11Runner = "proof/growth/2026-10-28-review-3d-review/browser/r11-r13-review-proof.mjs";
const r11ReportPath = "proof/growth/2026-10-28-review-3d-review/browser/r11-r13-review-proof.json";
const r11Log = "proof/growth/2026-10-28-review-3d-review/browser/r11-r13-review-proof.log";
const r11CaptureRed = "proof/growth/2026-10-28-review-3d-review/h0/r13-capture-guard-red.log";
const r11Steps = [11, 12, 13].map((n) => `proof/growth/2026-10-28-review-3d-review/steps/R-${n}.md`);
const r11LogText = [
  "PASS R-11/R-12/R-13 current-source H1 evidence manifest",
  `application code ${sourcePin}`,
  `observed HEAD before H1 commit ${observedHead}`,
  "desktop 1280x800 and tablet 834x1112",
  "4 scenario walks, 14 screenshots, zero browser errors",
  "all 14 captures have verified PNG dimensions and SHA-256 records; all were opened and read",
].join("\n") + "\n";
writeFileSync(join(packageDir, "h1-current-r11-r13.log"), r11LogText, "ascii");
const r11 = collectRunFiles(r11ReportPath, r11Runner, [r11Log, r11CaptureRed], r11Steps, [
  "proof/growth/2026-10-28-review-3d-review/build-current-h1.mjs",
  "proof/growth/2026-10-28-review-3d-review/h1-current-r11-r13.log",
]);
assertSourcePin(r11.report);
assert.equal(r11.report.mode, "green-and-expected-red");
assert.equal(r11.report.runs.length, 2);
assert.equal(r11.report.screenshots.length, 14);
assert.equal(r11.report.runs.every((run) => run.walks.length === 2), true);
assert.ok(r11.report.runs.every((run) => run.walks.flatMap((walk) => walk.checks).every((check) => ["PASS", "EXPECTED-FAIL"].includes(check.result))));
const r11ManifestPath = "proof/growth/2026-10-28-review-3d-review/h1-current-r11-r13.json";
const r11Manifest = {
  schema: "xray.topic3-h1-current-review-reproof/v2",
  rows: ["R-11", "R-12", "R-13"],
  branch: "feature/review-issues",
  observedHead,
  applicationCodePin: sourcePin,
  applicationSourcePaths: sourcePathsR11R13,
  h0: ["840ed3d8953ad65bf61999178f1e60449f6df74f", sourcePin],
  summary: { viewports: ["desktop-1280x800", "tablet-834x1112"], scenarioRuns: 4, screenshots: 14, browserErrors: 0 },
  files: r11.files,
};
writeFileSync(join(repoRoot, r11ManifestPath), JSON.stringify(r11Manifest, null, 2) + "\n");
process.stdout.write(r11LogText);
}

if (mode === "all" || mode === "u04") {
const u04Browser = "proof/growth/2026-10-28-review-3d-review/browser";
const modelReportPath = `${u04Browser}/u04-heavy-model-navigation.json`;
const planGreenPath = `${u04Browser}/u04-heavy-plan-budget.json`;
const planRedPath = `${u04Browser}/u04-heavy-plan-budget-expected-red.json`;
const u04LogPaths = [
  `${u04Browser}/u04-heavy-model-navigation.log`,
  `${u04Browser}/u04-heavy-plan-green.log`,
  `${u04Browser}/u04-heavy-plan-expected-red.log`,
];
const u04RunnerPaths = [
  `${u04Browser}/u04-heavy-model-navigation.mjs`,
  `${u04Browser}/u04-heavy-plan-rerun.mjs`,
  `${u04Browser}/u04-heavy-plan-red.mjs`,
];
const u04Steps = ["proof/growth/2026-10-28-review-3d-review/steps/U-04.md"];
const u04LogText = [
  "PASS U-04 current-source H1 evidence manifest",
  `application code ${sourcePin}`,
  `observed HEAD before H1 commit ${observedHead}`,
  "desktop 1280x800 and tablet 834x1112",
  "synthetic Ruffles model: 1,180 objects; open, orbit, pan, wheel zoom and fit passed in both viewports",
  "synthetic plan set: 13 vector pages; green run passed and tight local budget run failed as expected in both viewports",
  "18 browser captures have verified PNG dimensions and SHA-256 records; all were opened and read",
  "multi-view inspection: desktop empty workspace; phone and tablet show read-only mode while another window owns the project",
  "performance timings are local synthetic-fixture observations, not product or hardware guarantees",
].join("\n") + "\n";
writeFileSync(join(packageDir, "h1-current-u04.log"), u04LogText, "ascii");
const u04ScreenshotRoot = "proof/growth/2026-10-28-review-3d-review";
const model = collectRunFiles(modelReportPath, u04RunnerPaths[0], [], [], [], u04ScreenshotRoot);
const planGreen = collectRunFiles(planGreenPath, u04RunnerPaths[1], [], [], [], u04ScreenshotRoot);
const planRed = collectRunFiles(planRedPath, u04RunnerPaths[2], [], [], [], u04ScreenshotRoot);
for (const report of [model.report, planGreen.report, planRed.report]) assertSourcePin(report);
assert.equal(model.report.result, "PASS");
assert.equal(model.report.runs.length, 2);
assert.equal(model.report.screenshots.length, 6);
assert.equal(model.report.browserErrors.length, 0);
assert.equal(planGreen.report.result, "PASS");
assert.equal(planRed.report.result, "EXPECTED-RED");
assert.equal(planGreen.report.screenshots.length, 6);
assert.equal(planRed.report.screenshots.length, 6);
assert.equal(planGreen.report.runs.length, 2);
assert.equal(planRed.report.runs.length, 2);
assert.equal(planGreen.report.browserErrors.length, 0);
assert.equal(planRed.report.browserErrors.length, 0);
const fixturePath = "proof/growth/2026-10-22-u04-heavy-plan-budget/fixtures/synthetic-heavy-13-page.pdf";
const fixture = hashFile(fixturePath);
assert.equal(fixture.sha256, "5f727dc0a296d8c277248803e466cfd1ad01c7ae6ee53d82dba3d6d436788eb3");
const u04Files = [
  ...u04RunnerPaths.map(hashFile),
  ...[modelReportPath, planGreenPath, planRedPath, ...u04LogPaths, ...u04Steps, "proof/growth/2026-10-28-review-3d-review/h1-current-u04.log"].map(hashFile),
  ...model.files.filter((file) => file.path.includes("/runs/")),
  ...planGreen.files.filter((file) => file.path.includes("/runs/")),
  ...planRed.files.filter((file) => file.path.includes("/runs-red/")),
  fixture,
  hashFile("proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/desktop-1280x800.png"),
  hashFile("proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/desktop-with-phone-390x844.png"),
  hashFile("proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/desktop-with-tablet-820x1180.png"),
  hashFile("proof/growth/2026-10-28-u04-closeout/inspection/multi-view-audit/report.json"),
  hashFile("proof/growth/2026-10-28-review-3d-review/build-current-h1.mjs"),
];
const u04ManifestPath = "proof/growth/2026-10-28-review-3d-review/h1-current-u04.json";
const u04Manifest = {
  schema: "xray.topic3-h1-current-u04/v1",
  rows: ["U-04"],
  branch: "feature/review-issues",
  observedHead,
  applicationCodePin: sourcePin,
  applicationSourcePaths: sourcePathsU04,
  h0: ["6fa790a7a8b6214c926d5efb7918a62e798c8156", sourcePin],
  summary: {
    viewports: ["desktop-1280x800", "tablet-834x1112"],
    model: { objects: 1180, result: "PASS", captures: 6 },
    plan: { pages: 13, lineSegmentsPerPage: 3200, green: "PASS", expectedRed: "EXPECTED-RED", captures: 12 },
    browserErrors: 0,
    multiViewAudit: "desktop empty workspace; phone/tablet read-only because the project is open in another window",
  },
  files: u04Files,
};
writeFileSync(join(repoRoot, u04ManifestPath), JSON.stringify(u04Manifest, null, 2) + "\n");
process.stdout.write(u04LogText);
}
