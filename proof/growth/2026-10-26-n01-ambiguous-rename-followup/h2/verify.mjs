// Commit-pinned verification for the N-01 duplicate-source-ID test follow-up.
// The review, H0 source test and H1 proof/register commits are read from git blobs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const pkg = "proof/growth/2026-10-26-n01-ambiguous-rename-followup";
const review = "f03791dbdf763565fb73d32ce2f098fe34289d85";
const h0 = "78898551aed2469370b60b41bf5abfbaff4e344a";
const h1 = "09c47f2f7799fe9d48e43e15f6c686f9535b001b";
const baseline = "c008d8a388f1f5184e811a1ba4db4167defe57b2";
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const read = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const checks = [];
let failures = 0;

function check(name, run) {
  try {
    const detail = run();
    checks.push({ name, ok: true });
    console.log(`PASS ${name}${detail ? ` - ${detail}` : ""}`);
  } catch (error) {
    failures += 1;
    checks.push({ name, ok: false });
    console.log(`FAIL ${name} - ${error.message}`);
  }
}

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function isAncestor(ancestor, descendant) {
  git(["merge-base", "--is-ancestor", ancestor, descendant], { stdio: "ignore" });
}

function equalText(a, b) {
  return a.trimEnd().replaceAll("\r\n", "\n") === b.trimEnd().replaceAll("\r\n", "\n");
}

check("review, H0 and H1 commits exist in order", () => {
  for (const commit of [review, h0, h1]) git(["rev-parse", "--verify", `${commit}^{commit}`]);
  isAncestor(review, h0);
  isAncestor(h0, h1);
  return `review ${review} -> H0 ${h0} -> H1 ${h1}`;
});

check("H0 carries the permanent duplicate-source-ID regression", () => {
  const test = read(h0, "src/studio/industries/electrical/singleLineDiagram.test.ts");
  need(test.includes("electricalCircuitRenameError"), "refusal helper is not asserted");
  need(test.includes("ambiguous existing circuit id rename is refused without changing registry or linked records"), "permanent regression test is absent");
  need(test.includes('calculated = true'), "calculated-state preservation is not covered");
  return "duplicate registry rows, load, way, route and calculated state";
});

check("baseline snapshot is the pinned integration implementation", () => {
  const path = "src/studio/industries/electrical/electricalCircuitRename.ts";
  const fromCommit = read(baseline, path).replace('from "./electricalForm.ts"', 'from "../../../../src/studio/industries/electrical/electricalForm.ts"');
  const snapshot = read(h0, `${pkg}/h0/baseline-electricalCircuitRename.ts`);
  need(equalText(snapshot, fromCommit), "baseline snapshot differs from c008 source beyond its import path");
  return `source snapshot matches ${baseline}`;
});

check("baseline expected-red log exposes the original mutation", () => {
  const log = read(h0, `${pkg}/h0/red-before.log`);
  need(log.includes("not ok 1 - baseline refuses ambiguous id without mutation"), "baseline test did not fail");
  need(log.includes("calculated: false") && log.includes("circuitId: 'UNIQUE-1'"), "baseline mutation is not visible");
  need(log.includes("Expected baseline test exit: 1; observed: 1."), "expected exit code is not recorded");
  return "expected exit 1; old helper changes registry and calculated state";
});

check("focused, full source and TypeScript logs pass", () => {
  const focused = read(h0, `${pkg}/h0/focused-green.log`);
  const source = read(h0, `${pkg}/h0/source-suite.log`);
  const types = read(h0, `${pkg}/h0/typecheck.log`);
  need(focused.includes("tests 9") && focused.includes("pass 9") && focused.includes("fail 0") && focused.includes("Exit code: 0"), "focused suite is not 9/9");
  need(source.includes("tests 203") && source.includes("pass 203") && source.includes("fail 0") && source.includes("Exit code: 0"), "source suite is not 203/203");
  need(types.includes("Exit code: 0"), "TypeScript check did not exit 0");
  return "9/9 focused; 203/203 source; typecheck 0";
});

const green = JSON.parse(read(h1, `${pkg}/browser/N-01-green.json`));
check("current headless browser run passes at both required viewports", () => {
  need(green.result === "PASS" && green.headless === true, "browser run did not pass headlessly");
  need(green.source?.commit === h0, `browser source is ${green.source?.commit}`);
  need(green.browserErrors.length === 0, `${green.browserErrors.length} browser errors`);
  need(green.httpErrors.length === 0, `${green.httpErrors.length} HTTP errors`);
  need(green.runs.length === 2, `${green.runs.length} viewport runs`);
  for (const [run, width, height] of [[green.runs[0], 1280, 800], [green.runs[1], 834, 1112]]) {
    need(run.viewport.width === width && run.viewport.height === height, `${run.name} has the wrong viewport`);
    need(run.checks.length === 5 && run.checks.every((item) => item.pass), `${run.name} did not pass all five checks`);
  }
  return "10 checks across desktop and tablet, zero browser or HTTP errors";
});

check("all eight screenshot files match the pinned byte hashes and dimensions", () => {
  need(green.screenshots.length === 8, `${green.screenshots.length} captures`);
  for (const shot of green.screenshots) {
    const data = blob(h1, `${pkg}/browser/${shot.file}`);
    need(data.toString("ascii", 1, 4) === "PNG", `${shot.file} is not a PNG`);
    need(data.readUInt32BE(16) === shot.width && data.readUInt32BE(20) === shot.height, `${shot.file} dimensions differ`);
    need(sha256(data) === shot.sha256, `${shot.file} hash differs`);
  }
  return "8/8 inspected captures match their recorded hashes";
});

check("existing expected-red browser baseline remains recorded", () => {
  const red = JSON.parse(read(h1, "proof/growth/2026-10-25-n01-edge-case-followup/browser/N-01-red.json"));
  need(red.source?.commit === baseline, `expected-red source is ${red.source?.commit}`);
  need(red.result === "EXPECTED_RED" && red.headless === true, "baseline browser run is not an expected-red run");
  need(red.runs.length === 2 && red.runs.every((run) => run.checks.length === 2), "baseline run did not cover both viewports and defects");
  need(red.browserErrors.length === 0 && red.httpErrors.length === 0, "baseline browser run has browser or HTTP errors");
  return `pre-fix empty/duplicate rename baseline at ${baseline}`;
});

check("H1 coverage logs pass and register remains partial and unchecked", () => {
  const planning = read(h1, `${pkg}/h1/planning-tests.log`);
  const generated = read(h1, `${pkg}/h1/checklist-generate.log`);
  const countdown = read(h1, `${pkg}/h1/countdown.log`);
  const rowText = read(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const row = rowText.split(/\r?\n/).find((line) => line.startsWith("- [") && line.includes("**N-01 "));
  const validation = JSON.parse(read(h1, "planning/professional-coverage/validation.json"));
  const catalogue = JSON.parse(read(h1, "public/industry-coverage/catalogue.json"));
  const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-01");
  need(planning.includes("# tests 40") && planning.includes("# pass 40") && planning.includes("# fail 0") && planning.includes("Exit code: 0"), "planning tests did not pass 40/40");
  need(generated.includes('"requirements":375') && generated.includes('"profiles":68') && generated.includes('"workflowRevision":"99950e12748040cf"'), "generated catalogue counts or revision differ");
  need(countdown.includes("56 verified") && countdown.includes("106"), "register countdown changed");
  need(row?.startsWith("- [ ]") && row.includes("State: partial") && row.includes(`${pkg}/`), "H1 register row is checked, not partial, or lacks this evidence package");
  need(validation.verifiedRequirements === 56 && validation.requirements === 375, "validation counts differ");
  need(item?.state === "partial" && item.checked === false, "generated catalogue N-01 state differs");
  return "40/40 planning; 375 requirements; 56 verified; N-01 partial and unchecked";
});

check("current register links the new named step file", () => {
  const current = readFileSync(resolve(root, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8");
  const row = current.split(/\r?\n/).find((line) => line.startsWith("- [") && line.includes("**N-01 "));
  need(row?.startsWith("- [ ]") && row.includes(`${pkg}/steps/N-01.md`), "current N-01 row does not link the named step");
  return `${pkg}/steps/N-01.md`;
});

check("proof-expiry gate has no expired or unpinned rows", () => {
  const expiry = readFileSync(resolve(root, pkg, "h2", "proof-expiry.log"), "utf8");
  need(expiry.includes("14 current, 0 expired, 0 unpinned"), "verified-row proof expiry summary is not clean");
  need(expiry.includes("44 fresh, 0 stale"), "partial-row proof expiry summary is not clean");
  need(expiry.includes("Exit code: 0"), "proof-expiry gate did not exit 0");
  return "14 verified current; 44 partial proofs fresh; no expired or unpinned rows";
});

check("H1 contains the required step and unchanged limits", () => {
  const steps = read(h1, `${pkg}/steps/N-01.md`);
  need(steps.includes("Circuit identity is consistent across drawings and schedules."), "acceptance sentence is absent");
  need(steps.includes(review.slice(0, 8)) && steps.includes(h0), "step omits review or H0 commit");
  need(steps.includes("## Remaining limits") && steps.includes("State: partial") && steps.includes("N-01 remains unchecked"), "remaining boundary is absent");
  return `${pkg}/steps/N-01.md`;
});

check("H1 changes documentation and evidence only after H0", () => {
  const changed = git(["diff", "--name-only", h0, h1]).toString("utf8").trim().split(/\r?\n/).filter(Boolean);
  need(changed.every((path) => !path.startsWith("src/")), `H1 changed source: ${changed.filter((path) => path.startsWith("src/")).join(", ")}`);
  return `${changed.length} proof, register and generated-report paths; no source changes`;
});

console.log(`\n${failures ? "FAIL" : "PASS"} ${checks.length - failures}/${checks.length} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
