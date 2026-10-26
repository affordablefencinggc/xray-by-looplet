// Commit-pinned verification for N-06; evidence is read from the H0 and H1 git blobs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const H0 = "d35bd627c83d29570d5874053b70de43ad33959f";
const H1 = "deedca3346f6dde7276296f6ee39f27203141249";
const BASELINE = "198abcdcdaa09f7985a1f502aa8c700ee03e15df";
const PKG = "proof/growth/2026-10-26-electrical-wave4";
const CODE = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/earthingCheck.test.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/electricalIssueText.test.ts",
  "src/studio/industries/electrical/singleLineDiagram.test.ts",
];
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const text = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const checks = [];
let failures = 0;
let red;
let green;

function check(name, fn) {
  try {
    const detail = fn();
    checks.push({ name, pass: true, detail });
    console.log(`PASS ${name}${detail ? ` - ${detail}` : ""}`);
  } catch (error) {
    failures += 1;
    checks.push({ name, pass: false, error: error.message });
    console.log(`FAIL ${name} - ${error.message}`);
  }
}

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function pinned(rev) {
  return git(["rev-parse", "--verify", `${rev}^{commit}`]).toString().trim();
}

check("H0 and H1 commits exist and H0 precedes H1", () => {
  const h0 = pinned(H0);
  const h1 = pinned(H1);
  git(["merge-base", "--is-ancestor", h0, h1]);
  git(["merge-base", "--is-ancestor", h1, "HEAD"]);
  return `H0 ${h0.slice(0, 8)} -> H1 ${h1.slice(0, 8)}`;
});

check("all N-06 code and test paths are unchanged between H0 and H1", () => {
  for (const path of CODE) {
    const before = git(["rev-parse", `${H0}:${path}`]).toString().trim();
    const after = git(["rev-parse", `${H1}:${path}`]).toString().trim();
    need(before === after, `${path} differs`);
  }
  return `${CODE.length} paths match`;
});

check("H0 red-first tests failed before implementation; focused green tests passed 94/94; typecheck exited 0", () => {
  const redLog = text(H0, `${PKG}/h0/n06-red-earthing.log`);
  const greenLog = text(H0, `${PKG}/h0/n06-green-earthing.log`);
  const typecheckLog = text(H0, `${PKG}/h0/n06-typecheck.log`);
  need(/^exit: 1$/m.test(redLog), "red-first test run did not fail");
  need(/^.*tests 94$/m.test(greenLog) && /^.*pass 94$/m.test(greenLog) && /^.*fail 0$/m.test(greenLog), "focused green suite is not 94/94");
  need(/^exit: 0$/m.test(typecheckLog), "typecheck did not exit 0");
  return "expected red recorded; 94 passed, 0 failed; typecheck exit 0";
});

check("red and green harnesses name the H0 source tip, expected baseline and synthetic-only fixture", () => {
  red = JSON.parse(text(H1, `${PKG}/h1/n06-red-harness.json`));
  green = JSON.parse(text(H1, `${PKG}/h1/n06-green-harness.json`));
  need(red.result.startsWith("EXPECTED RED"), `red result is ${red.result}`);
  need(green.result === "PASS", `green result is ${green.result}`);
  for (const evidence of [red, green]) {
    need(evidence.source.testedTipCommit === H0, "wrong tested H0 tip");
    need(evidence.source.redBaselineCommit === BASELINE, "wrong expected-red baseline");
    need(evidence.source.h0Commit === H0.slice(0, 8), "wrong H0 pin");
    need(evidence.browserErrors.length === 0, "browser errors were recorded");
    need(evidence.syntheticFixture.noCustomerData === true, "fixture is not marked synthetic-only");
  }
  need(green.syntheticFixture.noMeasurementRecorded === true, "fixture records a measurement");
  return "expected-red and green provenance match; 0 browser errors; no customer data or measurement";
});

check("all red and green viewport checks pass with no document overflow", () => {
  for (const evidence of [red, green]) {
    need(evidence.runs.length === 2, "expected desktop and tablet runs");
    const names = new Set(evidence.runs.map((run) => run.viewport.name));
    need(names.has("desktop-1280x800") && names.has("tablet-834x1112"), "required viewports are absent");
    for (const run of evidence.runs) {
      const expectedChecks = evidence === red ? 3 : 4;
      const expectedCaptures = evidence === red ? 1 : 4;
      need(run.checks.length === expectedChecks, `${run.viewport.name}: ${run.checks.length} checks`);
      need(run.screenshots.length === expectedCaptures, `${run.viewport.name}: ${run.screenshots.length} captures`);
      need(run.checks.every((entry) => entry.pass), `${run.viewport.name} includes a failed check`);
      const overflow = run.checks.find((entry) => entry.id === "no-document-horizontal-overflow");
      need(overflow?.overflow === false, `${run.viewport.name} has horizontal overflow`);
    }
  }
  return "3 red and 4 green checks per viewport; no horizontal page overflow";
});

check("all ten pinned PNG captures match dimensions, byte counts and SHA-256", () => {
  const captures = [...red.screenshots, ...green.screenshots];
  need(captures.length === 10, `expected 10 captures, found ${captures.length}`);
  for (const shot of captures) {
    const bytes = blob(H1, `${PKG}/h1/${shot.file}`);
    need(bytes.toString("ascii", 1, 4) === "PNG", `${shot.file} is not a PNG`);
    need(bytes.readUInt32BE(16) === shot.viewport.width, `${shot.file} width differs`);
    need(bytes.readUInt32BE(20) === shot.viewport.height, `${shot.file} height differs`);
    need(bytes.length === shot.bytes, `${shot.file} byte count differs`);
    need(sha256(bytes) === shot.sha256, `${shot.file} SHA-256 differs`);
  }
  return "2 red and 8 green screenshot blobs verified";
});

check("pointer-lock guard precedes navigation in the pinned browser harness", () => {
  const harness = text(H1, `${PKG}/h1/n06-earthing-test-points.mjs`);
  const guard = harness.indexOf("requestPointerLock");
  const navigation = harness.indexOf("page.goto");
  need(guard >= 0 && navigation > guard, "pointer-lock guard is missing or late");
  return "guard precedes page.goto";
});

check("register and generated catalogue keep N-06 partial and unchecked", () => {
  const register = text(H1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const line = register.split(/\r?\n/).find((entry) => /^- \[[ x]\] \*\*N-06 /.test(entry));
  need(line, "N-06 row is missing");
  need(line.startsWith("- [ ]") && line.includes("State: partial"), "N-06 is ticked or not partial");
  need(line.includes("`d35bd627`") && line.includes(`${PKG}/h1/steps/N-06.md`), "row does not name H0 and H1 evidence");
  const catalogue = JSON.parse(text(H1, "public/industry-coverage/catalogue.json"));
  const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-06");
  need(item?.state === "partial" && item.checked === false, "catalogue row is not partial and unchecked");
  need(item.evidence.includes(`${PKG}/h1/steps/N-06.md`), "generated catalogue omits H1 step");
  return "register and catalogue remain partial, unchecked";
});

check("H1 step states acceptance, source commits and the remaining review and measurement limits", () => {
  const steps = text(H1, `${PKG}/h1/steps/N-06.md`);
  for (const value of [
    "conductors and test points link to reviewed design criteria",
    H0,
    BASELINE,
    "N-06 remains partial and unchecked",
    "not a review of a design document",
    "not compared with a measured test result",
    "lightning protection design or qualified review was supplied",
    "No production, native or hardware claim",
  ]) need(steps.includes(value), `step file omits ${value}`);
  return `${PKG}/h1/steps/N-06.md`;
});

check("H1 process records show the owned server stopped and port 8101 is clear", () => {
  const process = JSON.parse(text(H1, `${PKG}/h1/n06-dev-server-process.json`));
  const stop = JSON.parse(text(H1, `${PKG}/h1/n06-server-stop.json`));
  need(process.owner === "codex-t2" && process.port === 8101, "wrong process owner or port");
  need(process.listenerPid === stop.processIds.at(-1), "listener pid not recorded in stop record");
  need(process.processes.length === 5 && process.launcher.pid === process.launcherPid, "process tree is incomplete");
  need(stop.listenerStopped === true && stop.postStopVerification.includes("No recorded PID survived"), "server stop was not verified");
  return "owned launcher and five descendants recorded; listener stopped";
});

check("H1 coverage generation and walkthrough are present and whitespace-clean", () => {
  const generation = text(H1, `${PKG}/h1/n06-coverage-generate.log`);
  need(generation.includes('"requirements":375'), "coverage generator output is missing the 375 requirements count");
  const walk = text(H1, "walkthrough.md");
  need(walk.includes("## [N-06] Sourced earthing test-point criteria"), "walkthrough entry is missing");
  git(["show", "--check", "--oneline", H1]);
  return "coverage generation recorded; walkthrough entry present; git show --check passed";
});

console.log(`\n${failures ? "FAIL" : "PASS"} ${checks.length - failures}/${checks.length} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
