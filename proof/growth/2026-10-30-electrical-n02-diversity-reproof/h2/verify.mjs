import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";

const root = process.cwd();
const pkg = "proof/growth/2026-10-30-electrical-n02-diversity-reproof";
const codePin = "b614b730c6094de2b12fa9868b89c87b63eecc19";
const h0 = "ba4ee0a4f507e8d8b74a094ec9adc386f7e75d7c";
const h1 = "dcc15b84fb2e6c2e9eca8646a6c0e1d345d56478";
const passed = [];

function git(...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}
function file(relative) {
  return readFileSync(resolve(root, relative), "utf8");
}
function json(relative) {
  return JSON.parse(file(relative));
}
function check(condition, message) {
  assert.ok(condition, message);
  passed.push(message);
}
function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function pngSize(relative) {
  const bytes = readFileSync(resolve(root, relative));
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relative}: PNG signature`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes };
}

check(git("branch", "--show-current") === "feature/electrical-n02-diversity-reproof", "feature branch identity");
check(git("rev-parse", codePin) === codePin, "current integration code pin exists");
const commits = new Set(git("rev-list", "HEAD").split(/\r?\n/));
check(commits.has(h0) && commits.has(h1), "H0 and H1 commits are ancestors of the proof tip");
let baseIsAncestor = true;
try {
  execFileSync("git", ["merge-base", "--is-ancestor", codePin, "HEAD"], { cwd: root, stdio: "ignore" });
} catch {
  baseIsAncestor = false;
}
check(baseIsAncestor, "integration base is an ancestor");

const changed = git("diff", "--name-only", codePin, "HEAD").split(/\r?\n/).filter(Boolean);
check(changed.every(path => path.startsWith(`${pkg}/`) || path.startsWith("codex-work/deliveries/")), "branch changes are confined to N-02 proof and its delivery note");
for (const shared of ["PROFESSIONAL-A-Z-CHECKLIST.md", "planning/professional-coverage/validation.json", "scripts/src-test-files.json", "package.json", "package-lock.json"]) {
  check(!changed.includes(shared), `${shared} is unchanged`);
}
const status = execFileSync("git", ["status", "--porcelain", "-uall"], { cwd: root, encoding: "utf8" }).trimEnd();
const pending = status ? status.split(/\r?\n/) : [];
check(pending.every(line => {
  const path = line.slice(3).replace(/\\/g, "/");
  return path.startsWith(`${pkg}/`) || path.startsWith("codex-work/deliveries/");
}), "working tree has no pending changes outside the N-02 proof and delivery note");

const focused = file(`${pkg}/h0/focused-tests-rerun.log`);
check(/^# tests 110\r?$/m.test(focused) && /^# pass 110\r?$/m.test(focused) && /^# fail 0\r?$/m.test(focused) && file(`${pkg}/h0/focused-tests-rerun.exit`).trim() === "0", "current focused N-02 suites pass 110/110");
const red = file(`${pkg}/h0/expected-red-tests.log`);
check(/^# pass 19\r?$/m.test(red) && /^# fail 12\r?$/m.test(red) && file(`${pkg}/h0/expected-red-tests.exit`).trim() === "1", "historical baseline focused tests are expected-red at 19 pass and 12 fail");
const tsc = file(`${pkg}/h2/gates/tsc-exact.log`);
check(tsc.includes("COMMAND=npx tsc --noEmit") && tsc.includes("EXIT_CODE=0"), "exact npx TypeScript check exits zero");

const sourceLog = file(`${pkg}/h2/gates/source-tests.log`);
const totals = name => [...sourceLog.matchAll(new RegExp(`^INFO ${name} (\\d+)$`, "gm"))].map(match => Number(match[1]));
const sum = values => values.reduce((total, value) => total + value, 0);
check(sum(totals("tests")) === 5519 && sum(totals("pass")) === 5518 && sum(totals("skipped")) === 1 && sum(totals("fail")) === 0 && sourceLog.includes("EXIT_CODE=0"), "source suite passes 5518 of 5519 tests with one skip and no failures");
const planningLog = file(`${pkg}/h2/gates/planning-governance.log`);
check(planningLog.includes("INFO tests 34") && planningLog.includes("INFO pass 34") && planningLog.includes("INFO fail 0") && planningLog.includes("EXIT_CODE=0"), "planning and governance suites pass 34/34");

const build = json(`${pkg}/h2/gates/build-process.json`);
check(build.command === "npm run build" && build.exitCode === 0 && build.aggregateCpuCapPercent === 20 && build.jobCpuRateFlags === 5 && build.jobCpuRate === 2000 && build.activeJobProcessesAfterBuild === 1 && build.databaseUrlPresent === false, "production web build passes under verified 20 percent CPU cap and skips migration");

const expiry = file(`${pkg}/h2/gates/proof-expiry-default.log`);
check(expiry.includes("18 verified rows: 18 current, 0 expired, 0 unpinned") && expiry.includes("EXIT_CODE=0"), "default proof expiry has 18 current verified rows and none expired");
const registerExpiry = file(`${pkg}/h2/gates/proof-expiry-register.log`);
check(registerExpiry.includes("51 ticked rows outside the pricing-rows package: 51 current, 0 expired") && registerExpiry.includes("EXIT_CODE=0"), "register expiry has no expired ticked rows");

function checkBrowserRun(kind, device, planned) {
  const directory = kind === "green" ? "runs-green-r7" : "runs-expected-red-r6";
  const viewport = device === "desktop" ? "desktop-1280x800" : "tablet-834x1112";
  const relative = `${pkg}/h1/${directory}/${viewport}`;
  const browser = json(`${relative}/browser-results.json`);
  const launcher = json(`${relative}/launcher-results.json`);
  check(browser.verdict === "PASS" && browser.plannedOperations === planned && browser.completedOperations === planned && browser.browserErrors.length === 0 && browser.sourceCommitSha === codePin, `${kind} ${viewport} run passes ${planned}/${planned} with no browser errors`);
  check(launcher.verdict === "PASS" && launcher.nodeExitCode === 0 && launcher.sourceCommitSha === codePin, `${kind} ${viewport} runner exits zero on the integration code pin`);
}
checkBrowserRun("green", "desktop", 53);
checkBrowserRun("green", "tablet", 53);
checkBrowserRun("red", "desktop", 28);
checkBrowserRun("red", "tablet", 28);

for (const relative of [
  `${pkg}/h1/runs-expected-red-r6/desktop-1280x800`,
  `${pkg}/h1/runs-expected-red-r6/tablet-834x1112`,
  `${pkg}/h1/runs-green-r7/desktop-1280x800`,
  `${pkg}/h1/runs-green-r7/tablet-834x1112`,
]) {
  const directory = resolve(root, relative);
  const manifest = json(`${relative}/sha256-manifest.json`);
  for (const entry of manifest.entries) {
    const normalized = entry.path.replace(/\\/g, "/");
    const target = resolve(directory, normalized);
    assert.ok(target.startsWith(directory + sep), `${relative}/${entry.path}: manifest path remains inside run folder`);
    const bytes = readFileSync(target);
    assert.equal(bytes.length, entry.bytes, `${relative}/${entry.path}: manifest byte count`);
    assert.equal(sha256(bytes), entry.sha256, `${relative}/${entry.path}: manifest SHA-256`);
  }
  check(true, `${relative} SHA-256 manifest matches every artifact`);
}

const captures = [
  ["h1/mva-real-browser/desktop-plus-phone.png", "4519a98ae09489b4314cefdfc0e5df282bfa6a7c18a597bed74632c909674d75", 1280, 800],
  ["h1/mva-real-browser/desktop-plus-tablet.png", "fe6db6cccc8cf926f3f13a2e2176e6b928a9927c4fd12a3cde0ec3874e9459e9", 1280, 800],
  ["h1/runs-expected-red-r6/desktop-1280x800/01-phase-balance-unavailable.png", "5769704cefc517000e231c3397287f9b60a48fe9e0fb4f6333726dc2276473c3", 1280, 800],
  ["h1/runs-expected-red-r6/tablet-834x1112/01-phase-balance-unavailable.png", "4118a3874ebe75ddcaf33bb8883690b4189b684f12004a5bbaa3f655d8f6e575", 834, 1112],
  ["h1/runs-green-r7/desktop-1280x800/01-phase-balance-finding.png", "8fe8c434bc218a34e877d714acf0071711b4e1d046d750e508532c48b12f3227", 1280, 800],
  ["h1/runs-green-r7/desktop-1280x800/02-threshold-and-finding.png", "f5413f3b90953d987f0bebb729d07a4ce413848f49ca33f9b6892bb62c9266da", 1280, 800],
  ["h1/runs-green-r7/desktop-1280x800/03-after-reload.png", "e256a28ef2c462fd357d00c188097bc60b7def861ef34dd1712c9f1aec745632", 1280, 800],
  ["h1/runs-green-r7/tablet-834x1112/01-phase-balance-finding.png", "953bea093ac27afe973395d6bcb07dc950df2ad76b3a784ccb477e6b603fb9e6", 834, 1112],
  ["h1/runs-green-r7/tablet-834x1112/02-threshold-and-finding.png", "b0c7a7b218f98a864b0db5a89d78112a99f8e7023613033281ae2ce7970a6c03", 834, 1112],
  ["h1/runs-green-r7/tablet-834x1112/03-after-reload.png", "f43be115e84605585dfc393095a94b1eb1db11a911d48e02632b13178bc2a721", 834, 1112],
];
for (const [relative, expectedHash, width, height] of captures) {
  const image = pngSize(`${pkg}/${relative}`);
  assert.equal(sha256(image.bytes), expectedHash, `${relative}: reviewed SHA-256`);
  assert.equal(image.width, width, `${relative}: reviewed width`);
  assert.equal(image.height, height, `${relative}: reviewed height`);
}
check(true, "all 10 retained final captures match reviewed hashes and viewport dimensions");

const mva = json(`${pkg}/h1/mva-real-browser/audit.json`);
check(mva.browserErrors.length === 0 && mva.states.length === 2 && mva.states.some(state => state.device === "phone" && !state.featureStateInFrame) && mva.states.some(state => state.device === "tablet" && !state.featureStateInFrame), "MVA captures record read-only phone and tablet frames without taking over the workspace");
const register = file("PROFESSIONAL-A-Z-CHECKLIST.md");
const n02 = register.split(/\r?\n/).find(line => line.includes("**N-02 Electrical load schedules**"));
check(Boolean(n02?.startsWith("- [ ]") && n02.includes("State: partial")), "N-02 remains partial and unchecked in the chief-owned register");

for (const message of passed) console.log(`PASS ${message}`);
console.log(`RESULT PASS (${passed.length} checks)`);
