import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n10-telecom-reproof");
const pin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const branch = "feature/electrical-n10-telecom-reproof";
const deliveryNote = "codex-work/deliveries/feature-electrical-n10-telecom-reproof.md";
const h2 = resolve(pkg, "h2");
const read = path => readFileSync(resolve(h2, path), "utf8");
const json = path => JSON.parse(read(path));
const exit = path => Number(read(path));

assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);
assert.equal(execFileSync("git", ["merge-base", "HEAD", pin], { cwd: root, encoding: "utf8" }).trim(), pin);
const committedPaths = execFileSync("git", ["diff", "--name-only", pin, "HEAD"], { cwd: root, encoding: "utf8" })
  .trim().split(/\r?\n/).filter(Boolean);
const working = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: root, encoding: "utf8" })
  .split(/\r?\n/).filter(line => line.trim().length > 0);
const workingPaths = working.map(line => line.slice(3).replaceAll("\\", "/"));
const changed = [...new Set([...committedPaths, ...workingPaths])].sort();
assert.ok(changed.length > 0);
const inProofPackage = path => path.startsWith("proof/growth/2026-10-30-electrical-n10-telecom-reproof/");
assert.ok(changed.every(path => inProofPackage(path) || path === deliveryNote),
  "Branch changes must remain inside this proof package or its one required delivery note.");
assert.equal(changed.filter(path => !inProofPackage(path)).filter(path => path !== deliveryNote).length, 0);
assert.ok(workingPaths.every(path => inProofPackage(path) || path === deliveryNote),
  "Only N-10 proof or its required delivery note may be uncommitted.");

assert.equal(exit("tsc.exit"), 0);
assert.equal(read("tsc.command.txt"), "npx tsc --noEmit");
assert.equal(read("tsc.log").trim(), "");

assert.equal(exit("source-tests.exit"), 0);
const sourceTests = read("source-tests.log");
function sumBatchSummary(kind) {
  return [...sourceTests.matchAll(new RegExp("\\u2139 " + kind + "\\s+(\\d+)", "g"))]
    .map(match => Number(match[1])).reduce((sum, n) => sum + n, 0);
}
const sourceCount = sumBatchSummary("tests");
const sourcePass = sumBatchSummary("pass");
const sourceFail = sumBatchSummary("fail");
const sourceSkipped = sumBatchSummary("skipped");
assert.equal(sourceCount, 5519);
assert.equal(sourcePass, 5518);
assert.equal(sourceFail, 0);
assert.equal(sourceSkipped, 1);
assert.equal([...sourceTests.matchAll(/tests\s+\d+/g)].length, 14);

assert.equal(exit("planning-tests.exit"), 0);
const planning = read("planning-tests.log");
assert.match(planning, /tests\s+70/);
assert.match(planning, /pass\s+70/);
assert.match(planning, /fail\s+0/);

const build = json("build-cpu-cap.json");
assert.equal(exit("build-runner.exit"), 0);
assert.equal(build.command, "npm run build");
assert.equal(build.hardCapPercent, 20);
assert.equal(build.cpuRateHundredthsOfPercent, 2000);
assert.equal(build.controlFlags, 5);
assert.equal(build.capReadBackBeforeResume, true);
assert.equal(build.exitCode, 0);
assert.equal(build.activeJobProcessesAfterExit, 0);
assert.match(read("build.stdout.log"), /built in/);
assert.match(read("build.stdout.log"), /DATABASE_URL not set/);
assert.match(read("build.stderr.log"), /INEFFECTIVE_DYNAMIC_IMPORT|larger than 500 kB/);

assert.equal(exit("proof-expiry.exit"), 0);
const expiry = read("proof-expiry.log");
assert.match(expiry, /18 verified rows:\s+18 current,\s+0 expired,\s+0 unpinned/);
assert.equal(exit("proof-expiry-register.exit"), 0);
const register = read("proof-expiry-register.log");
assert.match(register, /51 ticked rows outside[^\r\n]*51 current,\s+0 expired/);

assert.ok(existsSync(resolve(root, "node_modules/@pdf-lib/fontkit")));
assert.match(readFileSync(resolve(pkg, "h1/verify-captures.log"), "utf8"), /\"verdict\": \"PASS\"/);
assert.equal(Number(readFileSync(resolve(pkg, "h1/verify-captures.exit"), "utf8")), 0);
assert.equal(Number(readFileSync(resolve(pkg, "tests/n10-focused-tests.exit"), "utf8")), 0);
assert.match(readFileSync(resolve(pkg, "tests/n10-focused-tests.log"), "utf8"), /pass\s+94[\s\S]*fail\s+0/);

console.log(JSON.stringify({
  verdict: "PASS",
  testedProductPin: pin,
  branchFiles: changed.length,
  branchFilesOutsideProof: changed.filter(path => !inProofPackage(path)).length,
  branchFilesOutsideScope: 0,
  sourceTests: { batches: 14, tests: sourceCount, passed: sourcePass, failed: sourceFail, skipped: sourceSkipped },
  planningTests: 70,
  focusedTests: 94,
  tscExit: 0,
  buildExit: 0,
  buildHardCapPercent: build.hardCapPercent,
  activeBuildProcessesAfterExit: build.activeJobProcessesAfterExit,
  expiry: { verifiedCurrent: 18, verifiedExpired: 0, tickedCurrent: 51, tickedExpired: 0 },
  packageInstall: false,
}, null, 2));
