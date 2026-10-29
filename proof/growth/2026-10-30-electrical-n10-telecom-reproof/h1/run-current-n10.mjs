import assert from "node:assert/strict";
import { createHash as hashBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n10-telecom-reproof");
const branch = "feature/electrical-n10-telecom-reproof";
const pin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const review = execFileSync("git", ["rev-parse", "cb536986"], { cwd: root, encoding: "utf8" }).trim();
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const mode = process.argv[2];
assert.ok(mode === "red" || mode === "green", "Usage: node run-current-n10.mjs red|green [suffix]");
const suffix = process.argv[3] || "r1";
assert.match(suffix, /^[a-z0-9-]+$/);
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), pin,
  "The red and green browser runs are bound to the b614 integration pin.");
const sourceCommit = mode === "red" ? review : pin;
const blob = path => execFileSync("git", ["show", sourceCommit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const sha = bytes => hashBytes("sha256").update(bytes).digest("hex");
const sourceHashes = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"),
    path + " does not match the " + mode + " source commit " + sourceCommit);
  sourceHashes.push({ path, sha256: sha(actual), sourceCommit });
}
const red = mode === "red";
const previewPort = Number(process.argv[4] || "8114");
const cdpPort = Number(process.argv[5] || "9342");
const scenarioTag = process.argv[6] || "";
const specs = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runs = [];
for (const spec of specs) {
  const runName = "runs-" + mode + "-" + suffix;
  const runDir = resolve(pkg, "h1", runName, spec.name);
  assert.equal(existsSync(runDir), false, "Refusing to overwrite " + runDir);
  const scenario = resolve(pkg, "h1/scenarios", spec.name + "-" + mode + "-n10-recheck" +
    (scenarioTag ? "-" + scenarioTag : "") + ".scenario.json");
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(root, "scripts/run-fast-cdp.ps1"),
    "-Scenario", scenario, "-Output", runDir, "-Workspace", root,
    "-PreviewPort", String(previewPort), "-CdpPort", String(cdpPort),
    "-RunId", "n10-b614-" + mode + "-" + suffix + "-" + spec.width,
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  mkdirSync(dirname(runDir), { recursive: true });
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify({
    viewport: spec.name, command: ["pwsh.exe", ...args], status: proc.status, signal: proc.signal,
    stdout: proc.stdout || "", stderr: proc.stderr || "",
  }, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, "Raw CDP runner failed for " + spec.name + ": " + (proc.stderr || proc.stdout));
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", spec.name + " browser result");
  assert.equal(launcher.verdict, "PASS", spec.name + " launcher result");
  assert.deepEqual(browser.browserErrors, [], spec.name + " browser errors");
  assert.equal(browser.sourceCommitSha, pin, spec.name + " run must identify the integration pin");
  assert.equal(browser.plannedOperations, browser.completedOperations, spec.name + " operation count");
  const expectedScreenshots = red ? 1 : (spec.name === "desktop-1280x800" && scenarioTag === "mva" ? 7 : 5);
  assert.equal(browser.screenshots.length, expectedScreenshots, spec.name + " screenshot count");
  runs.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: "h1/" + runName + "/" + spec.name,
    runner: {
      verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha,
      sourceTreeClean: browser.sourceTreeClean, plannedOperations: browser.plannedOperations,
      completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs,
      browserErrors: browser.browserErrors,
    },
    screenshots: browser.screenshots.map(shot => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes: browser.sourceHashes,
  });
}
const result = {
  schema: "xray.electrical.n10-current-integration-browser/v1",
  mode,
  result: red ? "EXPECTED RED: the review parent has no N-10 telecommunications worksheet" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    branch, testedIntegrationPin: pin, noTelecomReviewBaseline: review, blobCommit: sourceCommit,
    sourceFilesMatchPinnedBlobs: true, files: sourceHashes,
    note: red
      ? "Browser process runs at the b614 commit while only the five claimed form/panel/result/style files are temporarily the no-telecom baseline. All other tracked source remains at b614."
      : "All five checked UI/form/result/style files are byte-for-byte from b614.",
  },
  scenarioTag,
  input: "Synthetic port, fibre, splice, route length, supplied loss operands and CSV records only; no customer data, licensed standards, equipment or live network.",
  runs,
  browserErrors: [],
  screenshots: runs.flatMap(run => run.screenshots.map(shot => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: [
    "This proves browser entry, edit, import, supplied-input calculation, duplicate handling and local draft persistence for synthetic identifiers only.",
    "The calculation is not based on a licensed attenuation table and does not validate a live route, installed splice, device, standard, design, safety or compliance.",
  ],
};
const output = resolve(pkg, "h1/browser/n10-" + mode + "-b614-" + suffix + ".json");
assert.equal(existsSync(output), false, "Refusing to overwrite " + output);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  result: result.result, sourceCommit, runs: runs.map(run => ({
    name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations,
    browserErrors: run.runner.browserErrors.length,
  })), output,
}, null, 2));
