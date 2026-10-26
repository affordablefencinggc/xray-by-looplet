// Commit-pinned N-14 verification. Reads H0 and H1 artifacts from git blobs. Add --write-log to refresh verification.log.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../..");
const pkg = "proof/growth/2026-10-26-walk39-electrical-c";
const h1dir = `${pkg}/h1`;
const review = "26b8dbfc88196b463cce81ee26c2c6589577c8c1";
const h0 = "1d2f3f206c19804a03dfc793bb7f88b2cff4be60";
const h1 = "52e48793c52b6cf36bd5076ab35a34e382b02c61";
const baseline = review;
const lines = [`Commit-pinned verification of N-14 at ${new Date().toISOString()}`, `Review ${review}`, `H0 ${h0}`, `H1 ${h1}`, ""];
const checks = [];
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`], { encoding: "buffer" });
const text = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const need = (condition, message) => { if (!condition) throw Error(message); };
const parse = (commit, path) => JSON.parse(text(commit, path));
const check = (name, fn) => {
  try {
    const detail = fn();
    const line = `PASS ${name}${detail ? ` - ${detail}` : ""}`;
    checks.push({ name, ok: true, detail });
    lines.push(line);
    console.log(line);
  } catch (error) {
    const line = `FAIL ${name} - ${error.message}`;
    checks.push({ name, ok: false, detail: error.message });
    lines.push(line);
    console.log(line);
  }
};
const png = (commit, path, width, height, expectedHash) => {
  const bytes = blob(commit, path);
  need(bytes.toString("ascii", 1, 4) === "PNG", `${path} is not a PNG`);
  need(bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height, `${path} has the wrong viewport size`);
  need(sha256(bytes) === expectedHash, `${path} SHA-256 mismatch`);
  return bytes.length;
};
const verifyManifest = (runName) => {
  const prefix = `${h1dir}/${runName}`;
  const manifest = parse(h1, `${prefix}/sha256-manifest.json`);
  need(manifest.entries.length > 0, `${runName} manifest has no entries`);
  for (const item of manifest.entries) {
    const bytes = blob(h1, `${prefix}/${item.path}`);
    need(bytes.length === item.bytes, `${runName}/${item.path} byte count mismatch`);
    need(sha256(bytes) === item.sha256, `${runName}/${item.path} SHA-256 mismatch`);
  }
  return `${manifest.entries.length} files match the recorded hashes`;
};

check("review, H0 and H1 exist in order", () => {
  for (const commit of [review, h0, h1]) need(git(["rev-parse", "--verify", `${commit}^{commit}`]).toString().trim() === commit, `commit ${commit} missing`);
  git(["merge-base", "--is-ancestor", review, h0]);
  git(["merge-base", "--is-ancestor", h0, h1]);
  return `review ${review.slice(0, 8)} -> H0 ${h0.slice(0, 8)} -> H1 ${h1.slice(0, 8)}`;
});

check("H1 adds only this row's proof package", () => {
  const changed = git(["diff", "--name-only", h0, h1]).toString().trim().split(/\r?\n/).filter(Boolean);
  const outside = changed.filter((path) => !path.startsWith(`${h1dir}/`));
  need(changed.length === 31 && outside.length === 0, `changed ${changed.length} paths; outside package: ${outside.join(", ")}`);
  return `${changed.length} proof files; no source or row-register edits`;
});

check("H0 focused red and green tests and standing source suite are recorded", () => {
  const green = text(h0, `${pkg}/h0/green-summary-tests.log`);
  const red = text(h0, `${pkg}/h0/red-summary-tests.log`);
  const source = text(h0, `${pkg}/h0/src-tests.log`);
  const typecheck = text(h0, `${pkg}/h0/typecheck.log`);
  need(/tests 10/.test(green) && /pass 10/.test(green) && /fail 0/.test(green), "focused green log is not 10/10");
  need(/ERR_MODULE_NOT_FOUND/.test(red) && /fail 1/.test(red), "red log does not show the summary module was absent");
  need(/tests 34/.test(source) && /pass 34/.test(source) && /fail 0/.test(source), "source suite is not 34/34");
  need(/exit_code=0/.test(typecheck), "typecheck did not exit 0");
  return "focused tests 10/10; source tests 34/34; typecheck exit 0; expected red observed";
});

let green = null;
check("green browser journey passed on H0 with no unexpected browser errors", () => {
  green = parse(h1, `${h1dir}/green/browser-results.json`);
  const report = parse(h1, `${h1dir}/green-harness.json`);
  const binding = parse(h1, `${h1dir}/green/run-binding.json`);
  need(green.sourceCommitSha === h0 && report.sourceCommitSha === h0 && binding.sourceCommitSha === h0, "green source commit is not H0");
  need(green.verdict === "PASS" && report.verdict === "PASS", "green verdict is not PASS");
  need(green.completedOperations === green.plannedOperations && green.plannedOperations === 79, "green operations did not all complete");
  need(green.browserErrors.length === 0, `${green.browserErrors.length} unexpected browser error(s)`);
  need(report.screenshots.length === 6, "expected six green captures");
  return `${green.completedOperations}/${green.plannedOperations} operations, ${report.screenshots.length} captures, 0 browser errors`;
});

check("green viewport facts and export payload assertions pass", () => {
  need(green, "green browser result was not loaded");
  const views = green.receipts.filter((item) => item.opcode === "eval" && item.value?.horizontalOverflow !== undefined);
  need(views.length === 2, `expected two layout checks, found ${views.length}`);
  const sizes = new Set();
  for (const item of views) {
    need(item.value.horizontalOverflow === false, `${item.context} has horizontal overflow`);
    sizes.add(`${item.value.viewport.width}x${item.value.viewport.height}`);
  }
  need(sizes.has("1280x800") && sizes.has("834x1112"), "desktop and tablet layout facts are missing");
  const exportReceipt = green.receipts.find((item) => item.opcode === "eval" && item.value?.checks);
  need(exportReceipt && Object.values(exportReceipt.value.checks).length >= 14 && Object.values(exportReceipt.value.checks).every(Boolean), "one or more export payload checks failed");
  const staleReceipt = green.receipts.find((item) => Array.isArray(item.value) && item.value.some((entry) => entry?.state === "out-of-date"));
  need(staleReceipt && staleReceipt.value.filter((entry) => entry.state === "out-of-date").length === 4, "four electrical exports are not stale after the revision change");
  return "no overflow at either viewport; payload checks pass; four electrical exports become stale";
});

check("green expected cancellation is exact, bounded and separate from browser errors", () => {
  need(green, "green browser result was not loaded");
  const exactUrl = `${green.origin}/api/pricing-research`;
  need(green.expectedCancellations.length === 2, "expected one cancellation declaration per viewport");
  for (const item of green.expectedCancellations) {
    need(item.url === exactUrl && item.maximum === 2 && item.observed <= item.maximum, "cancellation URL or bound differs");
  }
  need(green.observedCancellations.every((item) => item.url === exactUrl && item.event.type === "Fetch" && item.event.errorText === "net::ERR_ABORTED" && item.event.canceled === true), "an observed cancellation does not match the declared status GET");
  return `${green.observedCancellations.length} exact status GET cancellations; 0 other browser errors`;
});

check("green screenshots and runner manifest match H1 blobs", () => {
  need(green, "green browser result was not loaded");
  const dims = { "desktop-1280x800": [1280, 800], "tablet-834x1112": [834, 1112] };
  for (const shot of green.screenshots) {
    const size = dims[shot.context];
    need(size, `unknown viewport ${shot.context}`);
    png(h1, `${h1dir}/green/${shot.file}`, size[0], size[1], shot.sha256);
  }
  need(green.screenshots.length === 6, `expected six green screenshots, found ${green.screenshots.length}`);
  return verifyManifest("green");
});

check("expected-red runs fail only on the missing export at the pre-H0 commit", () => {
  const report = parse(h1, `${h1dir}/red-harness-verification.json`);
  need(report.verdict === "PASS_EXPECTED_RED" && report.runs.length === 2, "expected two expected-red runs");
  for (const entry of report.runs) {
    need(entry.baselineCommit === baseline && entry.verdict === "EXPECTED_RED", `${entry.name} baseline metadata differs`);
    const raw = parse(h1, `${h1dir}/${entry.name}/browser-results.json`);
    const binding = parse(h1, `${h1dir}/${entry.name}/run-binding.json`);
    need(raw.sourceCommitSha === baseline && binding.sourceCommitSha === baseline, `${entry.name} is not on the pre-H0 commit`);
    need(raw.verdict === "FAIL" && raw.error?.name === "ProductFailure", `${entry.name} did not fail as a product assertion`);
    need(/Electrical summary export exists in the baseline/.test(raw.error.message), `${entry.name} failed for a different reason`);
    need(raw.browserErrors.length === 0, `${entry.name} had ${raw.browserErrors.length} browser error(s)`);
    need(raw.completedOperations === raw.plannedOperations - 1, `${entry.name} stopped before the expected final assertion`);
    need(raw.screenshots.length === 1, `${entry.name} expected one failure capture`);
    const shot = raw.screenshots[0];
    const width = entry.name.includes("desktop") ? 1280 : 834;
    const height = entry.name.includes("desktop") ? 800 : 1112;
    png(h1, `${h1dir}/${entry.name}/${shot.file}`, width, height, shot.sha256);
  }
  verifyManifest("red-desktop-1280x800");
  verifyManifest("red-tablet-834x1112");
  return "desktop and tablet fail only at the absent electrical summary export; 0 browser errors";
});

check("Topic 2 keeps N-14 partial and the step names both commits and its limit", () => {
  const topic = text(h1, "codex-work/TOPIC-2-electrical.md");
  need(topic.includes("| N-14 Testing and electrical handover | Test results link to installed circuit and equipment revision | partial |"), "N-14 topic row is not partial");
  const h1StepPath = `${h1dir}/steps/N-14.md`;
  const h1Step = text(h1, h1StepPath);
  need(h1Step.includes("Test results link to an installed circuit and equipment revision."), "H1 step omits the requirement");
  need(h1Step.includes(h0) && h1Step.includes("partial") && h1Step.includes("unchecked"), "H1 step omits H0 or partial/unchecked status");
  const currentStep = readFileSync(resolve(root, h1StepPath), "utf8");
  need(currentStep.includes(h0) && currentStep.includes(h1), "current step does not name H0 and H1 SHAs");
  need(currentStep.includes("no link to an installed equipment record or its revision"), "current step omits the remaining acceptance boundary");
  return "acceptance quoted; N-14 remains partial/unchecked; H0 and H1 SHAs pinned";
});

const passed = checks.filter((item) => item.ok).length;
const failures = checks.length - passed;
lines.push("", `${failures === 0 ? "PASS" : "FAIL"} ${passed}/${checks.length} checks, ${failures} failures`, "");
if (process.argv.includes("--write-log")) writeFileSync(resolve(root, pkg, "verification.log"), lines.join("\n"), "utf8");
console.log(`\n${failures === 0 ? "PASS" : "FAIL"} ${passed}/${checks.length} checks, ${failures} failures`);
process.exitCode = failures === 0 ? 0 : 1;
