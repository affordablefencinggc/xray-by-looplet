import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const packageRoot = resolve(root, "proof/growth/2026-10-27-electrical-security");
const review = execFileSync("git", ["rev-parse", "f88ee8aa"], { cwd: root, encoding: "utf8" }).trim();
const h0 = execFileSync("git", ["rev-parse", "68b72bd5"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), h0, "N-11 browser proof must run from final H0");
const red = process.argv.includes("--expect-red");
const suffixIndex = process.argv.indexOf("--suffix");
const suffix = suffixIndex < 0 ? "r1" : process.argv[suffixIndex + 1];
const port = (flag, fallback) => {
  const index = process.argv.indexOf(flag);
  return index < 0 ? fallback : Number(process.argv[index + 1]);
};
const previewPort = port("--preview-port", 8101);
const cdpPort = port("--cdp-port", 9347);
assert.match(suffix ?? "", /^[a-z0-9-]+$/, "a lowercase run suffix is required");
assert.ok(Number.isInteger(previewPort) && previewPort >= 1024 && previewPort <= 65535);
assert.ok(Number.isInteger(cdpPort) && cdpPort >= 1024 && cdpPort <= 65535 && cdpPort !== previewPort);
const mode = red ? "expect-red" : "green";
const blobCommit = red ? review : h0;
const files = [
  "src/studio/industries/electrical/CsvImportBox.tsx",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const blob = (commit, path) => execFileSync("git", ["show", `${commit}:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const sourceHashes = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = blob(blobCommit, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"), `${path} does not match proof mode ${blobCommit}`);
  return { path, workingSha256: digest(actual), gitBlobSha256: digest(expected), blobCommit };
});
const specs = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runs = [];
for (const spec of specs) {
  const runName = `runs-${red ? "red" : "green"}-${suffix}`;
  const runDir = resolve(packageRoot, `h1/${runName}/${spec.name}`);
  mkdirSync(dirname(runDir), { recursive: true });
  assert.equal(existsSync(runDir), false, `Refusing to overwrite browser run ${runDir}`);
  const scenario = resolve(packageRoot, `h1/scenarios/${spec.name}-${red ? "red" : "green"}-${suffix}.scenario.json`);
  const args = [
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(root, "scripts/run-fast-cdp.ps1"),
    "-Scenario", scenario, "-Output", runDir, "-Workspace", root,
    "-PreviewPort", String(previewPort), "-CdpPort", String(cdpPort), "-RunId", `n11-${red ? "red" : "green"}-${suffix}-${spec.width}`,
    "-AllowLocalExecution",
  ];
  const proc = spawnSync("pwsh.exe", args, { cwd: root, encoding: "utf8", windowsHide: true, timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  writeFileSync(join(runDir, "harness-process.json"), JSON.stringify({ viewport: spec.name, command: ["pwsh.exe", ...args], status: proc.status, signal: proc.signal, stdout: proc.stdout ?? "", stderr: proc.stderr ?? "" }, null, 2) + "\n", "utf8");
  if (proc.error) throw proc.error;
  assert.equal(proc.status, 0, `Raw CDP runner failed for ${spec.name}: ${proc.stderr || proc.stdout}`);
  const browser = JSON.parse(readFileSync(join(runDir, "browser-results.json"), "utf8"));
  const launcher = JSON.parse(readFileSync(join(runDir, "launcher-results.json"), "utf8"));
  assert.equal(browser.verdict, "PASS", `${spec.name} browser result`);
  assert.equal(launcher.verdict, "PASS", `${spec.name} launcher result`);
  assert.deepEqual(browser.browserErrors, [], `${spec.name} browser errors`);
  assert.equal(browser.sourceCommitSha, h0);
  assert.equal(browser.plannedOperations, browser.completedOperations);
  assert.equal(browser.screenshots.length, red ? 1 : 6, `${spec.name} screenshot count`);
  runs.push({
    name: spec.name,
    viewport: { width: spec.width, height: spec.height },
    runDir: `h1/${runName}/${spec.name}`,
    runner: { verdict: browser.verdict, launcherVerdict: launcher.verdict, sourceCommitSha: browser.sourceCommitSha, sourceTreeClean: browser.sourceTreeClean, completedOperations: browser.completedOperations, elapsedMs: browser.elapsedMs, browserErrors: browser.browserErrors },
    screenshots: browser.screenshots.map(shot => ({ file: shot.file, bytes: shot.bytes, sha256: shot.sha256 })),
    sourceHashes,
  });
}
const outputPath = resolve(packageRoot, `h1/browser/N-11-${red ? "red" : "green"}-${suffix}.json`);
assert.equal(existsSync(outputPath), false, "Refusing to overwrite an N-11 browser result");
mkdirSync(dirname(outputPath), { recursive: true });
const result = {
  schema: "xray.electrical.n11-security-browser/v1",
  mode,
  result: red ? "EXPECTED RED: review parent has no security schedule UI" : "PASS",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  preview: { port: previewPort, cdpPort },
  source: { branch: "feature/electrical-security", headCommit: h0, reviewCommit: review, sourceBlobCommit: blobCommit, sourceFilesMatchPinnedBlobs: true, files: sourceHashes },
  input: "Synthetic device identifiers, descriptions, source notes and CSV only. A synthetic credential sentinel is used only to prove that a refused import is cleared; its value is not persisted or returned.",
  runs,
  browserErrors: [],
  screenshots: runs.flatMap(run => run.screenshots.map(shot => ({ run: run.name, viewport: run.viewport, ...shot }))),
  limits: [
    "This proves the typed and imported schedule, exact identifier checks, source lines, refusal clearing and separate existence flag for synthetic input only.",
    "It does not assess camera views, access control, installed devices, security effectiveness, credentials, a standard, safety, compliance or qualified review.",
  ],
};
writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: result.result, sourceBlobCommit: blobCommit, runs: runs.map(run => ({ name: run.name, screenshots: run.screenshots.length, operations: run.runner.completedOperations, browserErrors: run.runner.browserErrors.length })), output: outputPath }, null, 2));
