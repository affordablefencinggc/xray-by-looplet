import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const h2Dir = dirname(fileURLToPath(import.meta.url));
const root = resolve(h2Dir, "../../../..");
const pack = "proof/growth/2026-10-26-n-import-paste-names";
const commits = {
  review: "804db4693857148237e81fac3d4888e6d23ab817",
  appH0: "16a25f824f1b5a773aa0f261b458e3580962b0dd",
  redSource: "a20f82b5af82606b63c29eb6f028064187944497",
  redProof: "22536544cbedb7fa6f0bd5be9c492c559cbbfcb0",
  greenSource: "f3217b58c487bbf3e6abd684bdb668bb293ddfed",
  greenH1: "69f4307e0446b5c7c6fe584106e33a348a9224fe",
  runnerH0: "4b23d782ba81abfcc11b19f85c852dbeb16db2fc",
  greenUndoH1: "7ed6a16f380026d3e257efa81ada6da9e7cace88",
  integrationTip: "b6730d4753cb3e784c0fe1dda1cc875b018d9429",
  integrationMerge: "e071808b6d9ecbe4f471c7acf5a3bacbb4973a70",
  stepPin: "1e4ff8e24c30a65b9925b8fc4ede359f810ec487",
  focusedTests: "c747d9de448cf6ffe3353574432b2697e6477f33",
};
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const read = relative => readFileSync(join(root, relative));
const text = relative => read(relative).toString("utf8");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const isAncestor = (older, newer) => execFileSync("git", ["merge-base", "--is-ancestor", older, newer], { cwd: root, stdio: "ignore" });
const currentHead = git("rev-parse", "HEAD");
const expectedSubjects = new Map([
  [commits.review, "review(N-01): assess repeated paste source names # checkpoint: N-01-paste-review"],
  [commits.appH0, "fix(N-01): number repeated pasted CSV sources # checkpoint: N-01-paste-h0"],
  [commits.redProof, "proof(N-01): capture repeated paste name failures # checkpoint: N-01-paste-red"],
  [commits.greenH1, "proof(N-01): verify repeated paste sources on desktop and tablet # checkpoint: N-01-paste-h1"],
  [commits.runnerH0, "test(N-01): support scoped Ctrl+Z in Fast CDP scenarios # checkpoint: N-01-paste-h0-r2"],
  [commits.greenUndoH1, "proof(N-01): record Ctrl+Z no-op paste persistence # checkpoint: N-01-paste-h1"],
  [commits.integrationMerge, "Merge integration into electrical paste naming # checkpoint: N-01-paste-merge"],
  [commits.stepPin, "proof(N-01): pin supplemental paste proof commit # checkpoint: N-01-paste-h1-note"],
  [commits.focusedTests, "proof(N-01): record focused importer test output # checkpoint: N-01-paste-h1-tests"],
]);
for (const [shaValue, subject] of expectedSubjects) {
  assert.equal(git("rev-parse", shaValue + "^{commit}"), shaValue, "commit exists: " + shaValue);
  assert.equal(git("show", "-s", "--format=%s", shaValue), subject, "checkpoint subject matches: " + shaValue);
}
assert.equal(git("branch", "--show-current"), "feature/electrical-paste-naming");
assert.deepEqual(git("show", "-s", "--format=%P", commits.integrationMerge).split(" ").sort(), [commits.integrationTip, commits.greenUndoH1].sort());
for (const shaValue of Object.values(commits)) isAncestor(shaValue, currentHead);
isAncestor(commits.redSource, commits.redProof);
isAncestor(commits.redProof, commits.appH0);
isAncestor(commits.review, commits.appH0);
isAncestor(commits.appH0, commits.runnerH0);
isAncestor(commits.runnerH0, commits.greenUndoH1);
isAncestor(commits.integrationTip, commits.integrationMerge);
isAncestor(commits.greenUndoH1, commits.integrationMerge);
isAncestor(commits.integrationMerge, commits.stepPin);
isAncestor(commits.stepPin, commits.focusedTests);

const rowLine = text("PROFESSIONAL-A-Z-CHECKLIST.md").split(/\r?\n/).find(line => line.includes("**N-01 Single-line and circuit diagrams**"));
assert.ok(rowLine, "N-01 row exists");
assert.match(rowLine, /^- \[ \] \*\*N-01/);
assert.match(rowLine, /State: partial/);
const step = text(pack + "/steps/N-01.md");
for (const value of [commits.review, commits.appH0, commits.runnerH0, commits.greenH1, commits.greenUndoH1, commits.stepPin, "partial and unchecked", "h0/focused-import-tests.log"]) assert.ok(step.includes(value), "step includes " + value);

const red = JSON.parse(text(pack + "/browser/red-baseline-r9/browser-results.json"));
assert.equal(red.sourceCommitSha, commits.redSource);
assert.equal(red.verdict, "FAIL");
assert.equal(red.plannedOperations, 108);
assert.equal(red.completedOperations, 107);
assert.equal(red.browserErrors.length, 0);
assert.match(red.error.message, /two distinct pasted batch sources/);
assert.match(red.error.message, /distinct pasted batch IDs/);

const expectedSources = {
  boards: ["Imported from pasted CSV 1, line 2", "Imported from pasted CSV 2, line 2"],
  mentions: ["Imported from pasted CSV 1, line 2", "Imported from pasted CSV 2, line 2"],
  segments: ["Imported from pasted CSV 1, line 2", "Imported from pasted CSV 2, line 2"],
  results: ["pasted CSV 1:line 2", "pasted CSV 2:line 2"],
  loads: ["Imported from pasted CSV 1, line 2", "Imported from pasted CSV 2, line 2"],
};
function verifyGreen(relative, expectedCommit, operations) {
  const result = JSON.parse(text(pack + "/" + relative + "/browser-results.json"));
  assert.equal(result.sourceCommitSha, expectedCommit);
  assert.equal(result.verdict, "PASS");
  assert.equal(result.plannedOperations, operations);
  assert.equal(result.completedOperations, operations);
  assert.equal(result.sourceTreeClean, false);
  assert.deepEqual(result.browserErrors, []);
  assert.deepEqual(result.cleanup.errors, []);
  assert.deepEqual([...result.cleanup.disposed].sort(), ["desktop", "tablet"]);
  assert.equal(result.screenshots.length, 10);
  assert.equal(result.expectedCancellations[0].maximum, 4);
  assert.equal(result.observedCancellations.length, 4);
  for (const event of result.observedCancellations) {
    assert.equal(event.url, "http://127.0.0.1:8101/api/pricing-research");
    assert.equal(event.event.canceled, true);
  }
  const directory = join(root, pack, relative);
  const manifest = JSON.parse(readFileSync(join(directory, "sha256-manifest.json"), "utf8"));
  const captures = new Map();
  for (const shot of result.screenshots) {
    const expectedSize = shot.context === "desktop" ? [1280, 800] : [834, 1112];
    const bytes = readFileSync(join(directory, shot.file));
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], expectedSize, shot.file + " dimensions");
    assert.equal(bytes.length, shot.bytes, shot.file + " byte length");
    assert.equal(sha(bytes), shot.sha256, shot.file + " SHA-256");
    assert.ok(manifest.entries.some(entry => entry.path === shot.file && entry.sha256 === shot.sha256), shot.file + " manifest hash");
    captures.set(shot.file, shot.sha256);
  }
  return { result, captures };
}
const green = verifyGreen("browser/paste-names-green", commits.greenSource, 118);
const greenUndo = verifyGreen("browser/paste-names-green-r2", commits.runnerH0, 121);
for (const [file, digest] of green.captures) assert.equal(greenUndo.captures.get(file), digest, file + " remains byte-identical to inspected green capture");
const undoKey = greenUndo.result.receipts.find(item => item.index === 51);
assert.equal(undoKey.opcode, "key");
assert.equal(undoKey.context, "desktop");
assert.equal(undoKey.value.key, "z");
assert.equal(undoKey.value.modifiers, 2);
assert.equal(undoKey.value.method, "Input.dispatchKeyEvent down/up");
assert.equal(greenUndo.result.receipts.find(item => item.index === 54).opcode, "navigate");
for (const index of [53, 61]) assert.deepEqual(greenUndo.result.receipts.find(item => item.index === index).value, expectedSources);
assert.deepEqual(greenUndo.result.receipts.find(item => item.index === 119).value, expectedSources);
const scenarioBytes = read(pack + "/browser/paste-names-green-r2.scenario.json");
assert.equal(sha(scenarioBytes), greenUndo.result.scenarioSha256);
assert.equal(sha(scenarioBytes), greenUndo.result.sourceHashes["scenario:paste-names-green-r2.scenario.json"]);
assert.equal(sha(read(pack + "/browser/paste-names-green-r2/scenario.json")), greenUndo.result.scenarioSha256);

const focused = text(pack + "/h0/focused-import-tests.log");
assert.match(focused, /^1\.\.32$/m);
assert.match(focused, /^# pass 32$/m);
assert.match(focused, /^# fail 0$/m);

function verifyRawLog(logRelative, sidecarRelative, expected) {
  const rendered = text(pack + "/" + logRelative);
  const headerHash = rendered.match(/^# Raw stream SHA-256: ([0-9a-f]{64})$/m);
  assert.ok(headerHash, logRelative + " preserves original output digest");
  const compressed = text(pack + "/" + sidecarRelative).trim();
  const raw = inflateRawSync(Buffer.from(compressed, "base64"));
  assert.equal(sha(raw), headerHash[1], logRelative + " raw output digest");
  const exact = raw.toString("utf8");
  for (const line of expected) assert.ok(exact.includes(line), logRelative + " exact output has " + line);
  return rendered;
}
const sourceLog = verifyRawLog("h2/merged-tip-src-tests.log", "h2/merged-tip-src-tests.raw-utf8-deflate-base64.txt", ["tests 239", "pass 239", "fail 0"]);
assert.match(sourceLog, /INFO tests 239/);
assert.match(sourceLog, /INFO pass 239/);
assert.match(sourceLog, /INFO fail 0/);
const planningLog = text(pack + "/h2/merged-tip-planning-tests.log");
assert.match(planningLog, /^1\.\.34$/m);
assert.match(planningLog, /^# pass 34$/m);
assert.match(planningLog, /^# fail 0$/m);
const fastCdpLog = text(pack + "/h2/merged-tip-fast-cdp-tests.log");
assert.match(fastCdpLog, /^1\.\.20$/m);
assert.match(fastCdpLog, /^# pass 20$/m);
assert.match(fastCdpLog, /^# fail 0$/m);
assert.match(text(pack + "/h2/merged-tip-typecheck.log"), /Command: npx tsc --noEmit\nResult: PASS \(exit 0\)/);

const build = JSON.parse(text(pack + "/h2/merged-tip/build-process.json"));
assert.equal(build.schema, "xray.local-build-cap/v1");
assert.equal(build.host, "DANIELS");
assert.equal(build.sourceCommit, commits.integrationMerge);
assert.equal(build.cpuCap.mode, "Windows Job Object hard cap");
assert.equal(build.cpuCap.aggregatePercent, 20);
assert.equal(build.cpuCap.rate, 2000);
assert.equal(build.cpuCap.flags, 5);
assert.equal(build.cpuCap.childAssignedWhileSuspended, true);
assert.equal(build.child.inCappedJob, true);
assert.equal(build.child.priority, "BelowNormal");
assert.equal(build.result.exitCode, 0);
assert.equal(build.result.descendantsDrained, true);
assert.match(text(pack + "/h2/merged-tip/web-build.stdout.log"), /built in/);
assert.match(text(pack + "/h2/merged-tip/web-build.stderr.log"), /INEFFECTIVE_DYNAMIC_IMPORT/);
assert.match(text(pack + "/h2/merged-tip/web-build.stderr.log"), /Some chunks are larger than 500 kB/);
assert.match(text(pack + "/h2/dans1-availability.log"), /Permission denied/);
assert.match(text(pack + "/h2/merged-tip-proof-expiry.log"), /15 verified rows: 15 current, 0 expired, 0 unpinned/);
assert.match(text(pack + "/h2/merged-tip-proof-expiry.log"), /43 partial rows with a pinned proof: 43 fresh, 0 stale/);
assert.match(text(pack + "/h2/merged-tip-countdown.log"), /57 verified, 15\.2% complete/);
assert.match(text(pack + "/h2/merged-tip-countdown.log"), /318 of 375 rows to go/);

function assertAsciiTree(directory) {
  for (const name of readdirSync(directory)) {
    const file = join(directory, name);
    if (statSync(file).isDirectory()) assertAsciiTree(file);
    else for (const byte of readFileSync(file)) assert.ok(byte < 0x80, file + " must be ASCII");
  }
}
assertAsciiTree(h2Dir);
for (const relative of [
  "scripts/fast-cdp.mjs",
  "scripts/run-fast-cdp.ps1",
  "scripts/invoke-dans1-fast-cdp.ps1",
]) {
  const sourceAtRunnerH0 = execFileSync("git", ["show", commits.runnerH0 + ":" + relative], { cwd: root });
  assert.equal(sha(sourceAtRunnerH0), greenUndo.result.sourceHashes[relative.split("/").at(-1)], relative + " run source hash");
}

console.log("PASS: review, app H0, runner H0, expected-red, H1 proof, and focused-test commits are present and ancestral");
console.log("PASS: expected-red baseline fails on reused pasted names; green journeys pass 118/118 and 121/121");
console.log("PASS: real desktop Ctrl+Z uses CDP modifiers=2; all five source pairs remain unchanged before and after reload");
console.log("NOTE: browser receipts record sourceTreeClean=false; tracked source commits and runner hashes are pinned.");
console.log("PASS: all 20 desktop/tablet green screenshots match receipt hashes, PNG dimensions, manifests, and each other");
console.log("PASS: focused import tests 32/32; merged-tip Fast CDP 20/20, planning 34/34, source 239/239, typecheck exit 0");
console.log("PASS: merged integration tip is pinned; capped production build exit 0 at 20 percent on DANIELS; descendants drained");
console.log("PASS: proof-expiry has 0 expired, 0 unpinned, 0 stale partial proofs; count remains 57/375");
console.log("PASS: N-01 remains unchecked and partial; proof text and H2 evidence are ASCII");
console.log("VERIFIED_HEAD " + currentHead);
console.log("H0_APP " + commits.appH0);
console.log("H0_RUNNER " + commits.runnerH0);
console.log("H1_PROOF " + commits.greenH1 + " " + commits.greenUndoH1);
console.log("H1_STEP_AND_TESTS " + commits.stepPin + " " + commits.focusedTests);
console.log("INTEGRATION_MERGE " + commits.integrationMerge + " FROM " + commits.integrationTip);