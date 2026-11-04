import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";

const root = process.cwd();
const proofRoot = "proof/growth/2026-10-30-electrical-n11-security-reproof";
const testedPin = "2afdefae51ec4ae9968b7d6c44fdd903b9d08480";
const reviewPin = "f88ee8aa728dce5b73cf13d181076bf72a5744a8";
const branchExpected = "feature/electrical-n11-security-schedule";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const branch = git("branch", "--show-current");
const head = git("rev-parse", "HEAD");
assert.equal(branch, branchExpected);
assert.equal(head, testedPin, "Browser proof must run at the recorded integration pin");
const red = process.argv.includes("--expect-red");
const suffixArg = process.argv.indexOf("--suffix");
const suffix = suffixArg < 0 ? "r1" : process.argv[suffixArg + 1];
const scenarioSuffixArg = process.argv.indexOf("--scenario-suffix");
const scenarioSuffix = scenarioSuffixArg < 0 ? "r1" : process.argv[scenarioSuffixArg + 1];
assert.match(scenarioSuffix ?? "", /^[a-z0-9-]+$/);
const port = (flag, fallback) => {
  const index = process.argv.indexOf(flag);
  return index < 0 ? fallback : Number(process.argv[index + 1]);
};
const previewPort = port("--preview-port", 8129);
const cdpPort = port("--cdp-port", 9349);
assert.match(suffix, /^[a-z0-9-]+$/);
assert.ok(Number.isInteger(previewPort) && previewPort >= 1024 && previewPort <= 65535);
assert.ok(Number.isInteger(cdpPort) && cdpPort >= 1024 && cdpPort <= 65535 && cdpPort !== previewPort);
const mode = red ? "expected-red" : "green";
const blobCommit = red ? reviewPin : testedPin;
const files = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const normalize = bytes => bytes.toString("utf8").replace(/\r\n/g, "\n");
const sourceHashes = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(blobCommit, path);
  assert.equal(normalize(actual), normalize(expected), `${path} does not match browser proof mode ${blobCommit}`);
  return { path, workingSha256: hash(actual), gitBlobSha256: hash(expected), blobCommit };
});
const specs = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runToken = Date.now().toString(36);
const runs = [];
for (const spec of specs) {
  const runName = `runs-${red ? "red" : "green"}-${suffix}`;
  const runDir = resolve(root, "node_modules/.cache/xray-n11-wave31-runs", runName, spec.name);
  mkdirSync(join(runDir, ".."), { recursive: true });
  assert.equal(existsSync(runDir), false, `Refusing to overwrite browser run ${runDir}`);
  const scenario = resolve(root, proofRoot, "h3/scenarios/" + spec.name + "-" + (red ? "red" : "green") + "-" + scenarioSuffix + ".scenario.json");
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(root, proofRoot, "h3/run-fast-cdp-wave31.ps1"),
    "-Scenario", scenario, "-Output", runDir, "-Workspace", root,
    "-PreviewPort", String(previewPort), "-CdpPort", String(cdpPort),
    "-RunId", `n11-reproof-${red ? "red" : "green"}-${suffix}-${runToken}-${spec.width}`,
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify({ viewport: spec.name, command: ["pwsh.exe", ...args], status: proc.status, signal: proc.signal, stdout: proc.stdout ?? "", stderr: proc.stderr ?? "" }, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, `Raw CDP runner failed for ${spec.name}: ${proc.stderr || proc.stdout}`);
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", `${spec.name} browser result`);
  assert.equal(launcher.verdict, "PASS", `${spec.name} launcher result`);
  assert.deepEqual(browser.browserErrors, [], `${spec.name} browser errors`);
  assert.equal(browser.sourceCommitSha, testedPin);
  assert.equal(browser.plannedOperations, browser.completedOperations);
  const expectedCaptures = red ? 1 : (spec.width === 1280 ? 8 : 6);
  assert.equal(browser.screenshots.length, expectedCaptures, `${spec.name} screenshot count`);
  runs.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: "node_modules/.cache/xray-n11-wave31-runs/" + runName + "/" + spec.name,
    runner: { verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha, sourceTreeClean: browser.sourceTreeClean, completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs, browserErrors: browser.browserErrors },
    screenshots: browser.screenshots.map(shot => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes,
  });
}
const outputPath = resolve(root, proofRoot, "h3/browser/N-11-" + (red ? "red" : "green") + "-" + suffix + ".json");
assert.equal(existsSync(outputPath), false, "Refusing to overwrite an N-11 browser result");
mkdirSync(join(outputPath, ".."), { recursive: true });
const result = {
  schema: "xray.electrical.n11-security-wave31-browser/v1",
  mode,
  result: red ? "EXPECTED RED: review parent has no security schedule UI" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  preview: { port: previewPort, cdpPort },
  runToken,
  scenarioSuffix,
  source: { branch, headCommit: testedPin, integrationPin: testedPin, reviewCommit: reviewPin, sourceBlobCommit: blobCommit, sourceFilesMatchPinnedBlobs: true, files: sourceHashes },
  input: "Synthetic device identifiers, descriptions, source notes and CSV only. A synthetic credential sentinel is used only to prove refused import clearing; its value is not persisted or returned.",
  runs,
  browserErrors: [],
  screenshots: runs.flatMap(run => run.screenshots.map(shot => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: [
    "This reproof checks the typed and imported schedule, identifier findings, source notes, refused credential-column clearing, and separate existence flag for synthetic input only.",
    "It does not assess camera views, access-control rules, installed devices, security effectiveness, standards, compliance, qualified review, production, native applications or hardware."
  ]
};
writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ result: result.result, branch, head, sourceBlobCommit: blobCommit, runs: runs.map(run => ({ name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations, browserErrors: run.runner.browserErrors.length })), output: outputPath }, null, 2));





