import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = "proof/growth/2026-10-30-electrical-n10-wave29-reproof";
const pin = "7683fbe5d2223dae570a744277ac999d5ba56e5d";
const branch = "feature/electrical-n10-wave29-reproof";
const deliveryNote = "codex-work/deliveries/feature-electrical-n10-wave29-reproof.md";
const h2 = resolve(root, pkg, "h2");
const read = name => readFileSync(resolve(h2, name), "utf8");
const json = name => JSON.parse(read(name));
const exit = name => Number(read(name).trim());
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const pinAncestor = execFileSync("git", ["merge-base", "HEAD", pin], { cwd: root, encoding: "utf8" }).trim();
assert.equal(pinAncestor, pin);
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);

const committedPaths = execFileSync("git", ["diff", "--name-only", pin, "HEAD"], { cwd: root, encoding: "utf8" })
  .trim().split(/\r?\n/).filter(Boolean).map(path => path.replaceAll("\\", "/"));
const statusLines = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
  .split(/\r?\n/).filter(line => line.trim().length > 0);
const workingPaths = statusLines.map(line => line.slice(3).replaceAll("\\", "/"));
const changedPaths = [...new Set([...committedPaths, ...workingPaths])].sort();
const inProof = path => path.startsWith(pkg + "/");
assert.ok(changedPaths.length > 0);
assert.ok(changedPaths.every(path => inProof(path) || path === deliveryNote || path.startsWith("proof/growth/2026-10-30-electrical-n05-lighting/")));
assert.ok(workingPaths.every(path => inProof(path) || path === deliveryNote || path.startsWith("proof/growth/2026-10-30-electrical-n05-lighting/")));

const snapshot = JSON.parse(readFileSync(resolve(root, pkg, "h0/preexisting-worktree-snapshot.json"), "utf8"));
const expectedPreexisting = snapshot.files.map(file => file.path.replaceAll("\\", "/")).sort();
const visiblePreexisting = [];
for (const file of snapshot.files) {
  const normalized = file.path.replaceAll("\\", "/");
  const ignored = spawnSync("git", ["check-ignore", "--quiet", "--", file.path], { cwd: root }).status === 0;
  if (!ignored) visiblePreexisting.push(normalized);
}
const currentPreexisting = workingPaths.filter(path => path.startsWith("proof/growth/2026-10-30-electrical-n05-lighting/")).sort();
assert.deepEqual(currentPreexisting, visiblePreexisting.sort(), "Visible unrelated pre-existing N-05 status entries must remain unchanged.");
for (const file of snapshot.files) {
  const normalized = file.path.replaceAll("\\", "/");
  const bytes = readFileSync(resolve(root, file.path));
  assert.equal(bytes.length, file.bytes, "Pre-existing file byte count: " + file.path);
  assert.equal(sha(bytes), file.sha256, "Pre-existing file hash: " + file.path);
  const line = statusLines.find(entry => entry.slice(3).replaceAll("\\", "/") === normalized);
  const ignored = spawnSync("git", ["check-ignore", "--quiet", "--", file.path], { cwd: root }).status === 0;
  if (ignored) assert.equal(line, undefined, "Ignored pre-existing file must remain outside git status: " + file.path);
  else assert.ok(line?.startsWith("??"), "Pre-existing file must remain untracked: " + file.path);
}

const productDiff = execFileSync("git", ["diff", "--name-only", pin, "HEAD", "--", "src", "package.json", "package-lock.json", "scripts/src-test-files.json", "public/industry-coverage", "PROFESSIONAL-A-Z-CHECKLIST.md"], { cwd: root, encoding: "utf8" }).trim();
assert.equal(productDiff, "", "No product, test, package, manifest, coverage or register changes are allowed for this proof-only recheck.");

assert.equal(exit("source-tests.exit"), 0);
const source = read("source-tests.log");
const summaries = kind => [...source.matchAll(new RegExp("\\u2139 " + kind + "\\s+(\\d+)", "g"))].map(match => Number(match[1]));
const sourceTests = summaries("tests").reduce((sum, value) => sum + value, 0);
const sourcePass = summaries("pass").reduce((sum, value) => sum + value, 0);
const sourceFail = summaries("fail").reduce((sum, value) => sum + value, 0);
const sourceSkipped = summaries("skipped").reduce((sum, value) => sum + value, 0);
assert.equal(summaries("tests").length, 13);
assert.equal(sourceTests, 5602);
assert.equal(sourcePass, 5601);
assert.equal(sourceFail, 0);
assert.equal(sourceSkipped, 1);

assert.equal(exit("tsc.exit"), 0);
assert.equal(read("tsc.command.txt").trim(), "npx tsc --noEmit");
assert.equal(read("tsc.log").trim(), "");
assert.equal(exit("planning-tests.exit"), 0);
const planning = read("planning-tests.log");
assert.match(planning, /^# tests 34$/m);
assert.match(planning, /^# pass 34$/m);
assert.match(planning, /^# fail 0$/m);

assert.equal(exit("proof-expiry.exit"), 0);
assert.match(read("proof-expiry.log"), /20 verified rows:\s+20 current,\s+0 expired,\s+0 unpinned/);
assert.match(read("proof-expiry.log"), /38 partial rows with a pinned proof:\s+2 fresh,\s+36 stale/);
assert.equal(exit("proof-expiry-register.exit"), 0);
assert.match(read("proof-expiry-register.log"), /54 ticked rows outside[^\r\n]*54 current,\s+0 expired/);

assert.equal(exit("build-runner.exit"), 0);
const build = json("build-cpu-cap.json");
assert.equal(build.sourceCommit, pin);
assert.equal(build.command, "npm run build");
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.controlFlags, 5);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.exitCode, 0);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.match(read("build.stdout.log"), /built in/);
assert.match(read("build.stdout.log"), /DATABASE_URL not set/);
assert.ok(existsSync(resolve(root, "node_modules/@pdf-lib/fontkit")));

assert.equal(Number(readFileSync(resolve(root, pkg, "h1/verify-captures.exit"), "utf8").trim()), 0);
assert.match(readFileSync(resolve(root, pkg, "h1/verify-captures.log"), "utf8"), /"verdict": "PASS"/);
const red = JSON.parse(readFileSync(resolve(root, pkg, "h1/browser/n10-red-wave29-r3.json"), "utf8"));
const green = JSON.parse(readFileSync(resolve(root, pkg, "h1/browser/n10-green-wave29-r1.json"), "utf8"));
assert.deepEqual(red.runs.map(run => run.runner.completedOperations), [17, 17]);
assert.deepEqual(green.runs.map(run => run.runner.completedOperations), [97, 88]);
assert.deepEqual([...red.browserErrors, ...green.browserErrors], []);
const desktop = JSON.parse(readFileSync(resolve(root, pkg, green.runs[0].runDir, "browser-results.json"), "utf8"));
const phoneLease = desktop.receipts.find(receipt => receipt.opcode === "eval" && receipt.value?.readOnly === true);
assert.ok(phoneLease, "MVA phone frame should record the read-only workspace lease.");
assert.equal(phoneLease.value.featureVisible, false);

const focused = readFileSync(resolve(root, pkg, "tests/n10-focused-tests.log"), "utf8");
assert.match(focused, /tests\s+94/);
assert.match(focused, /pass\s+94/);
assert.match(focused, /fail\s+0/);
assert.equal(readFileSync(resolve(root, pkg, "tests/n10-focused-tests.exit"), "utf8").trim(), "0");

console.log(JSON.stringify({
  verdict: "PASS",
  branch,
  testedProductPin: pin,
  branchPaths: committedPaths.length,
  sourceTests: { batches: 13, tests: sourceTests, passed: sourcePass, skipped: sourceSkipped, failed: sourceFail },
  focusedTests: 94,
  planningTests: 34,
  tscExit: 0,
  buildExit: 0,
  buildHardCapPercent: build.hardCapPercent,
  expiry: { verifiedCurrent: 20, verifiedExpired: 0, tickedCurrent: 54, tickedExpired: 0, partialFresh: 2, partialStale: 36 },
  expectedRedOperations: red.runs.map(run => run.runner.completedOperations),
  greenOperations: green.runs.map(run => run.runner.completedOperations),
  mvaPhoneFeatureVerified: false,
  preservedPreexistingFilesOnDisk: expectedPreexisting.length,
  visiblePreexistingUntrackedFiles: visiblePreexisting.length,
  productCodeDiff: 0,
}, null, 2));