// Commit-pinned verification for N-04. It reads the H0 and H1 evidence from git blobs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const H0 = "bffa7f84ee5eeb68477e02c00a4d41885030e1a6";
const H1 = "5e02d082e43284552da018833cf67ccfb5c4b8af";
const BASELINE = "31af890bbd2d5ec7b4044c973af7a7e3bcefb4d0";
const PKG = "proof/growth/2026-10-26-electrical-wave4";
const CODE = [
  "src/studio/industries/electrical/protectionCheck.ts",
  "src/studio/industries/electrical/protectionCheck.test.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalForm.test.ts",
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
];
const git = (args, options = {}) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...options });
const blob = (commit, path) => git(["show", `${commit}:${path}`]);
const readText = (commit, path) => blob(commit, path).toString("utf8");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const checks = [];
let failures = 0;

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

let red;
let green;
let register;
let catalogue;
let steps;

check("H0 and H1 commits exist and H0 precedes H1", () => {
  const h0 = pinned(H0);
  const h1 = pinned(H1);
  git(["merge-base", "--is-ancestor", h0, h1]);
  return `H0 ${h0.slice(0, 8)} -> H1 ${h1.slice(0, 8)}`;
});

check("N-04 source and test paths are unchanged between H0 and H1", () => {
  for (const path of CODE) {
    const before = git(["rev-parse", `${H0}:${path}`]).toString().trim();
    const after = git(["rev-parse", `${H1}:${path}`]).toString().trim();
    need(before === after, `${path} differs`);
  }
  return `${CODE.length} paths match`;
});

check("H0 red-first test log fails before the change and H0 green tests pass 63/63", () => {
  const redLog = readText(H0, `${PKG}/h0-red-protection.log`);
  const greenLog = readText(H0, `${PKG}/h0-green-protection.log`);
  need(Number((redLog.match(/^# fail (\d+)/m) ?? [])[1]) > 0, "red-first log has no failing tests");
  need(/^# pass 63$/m.test(greenLog) && /^# fail 0$/m.test(greenLog), "H0 green log is not 63/63");
  return "red-first failure preserved; 63 passed, 0 failed";
});

check("post-merge focused suite passes 63/63", () => {
  const log = readText(H1, `${PKG}/h0-merge-31af890b-focused.log`);
  need(/^# pass 63$/m.test(log) && /^# fail 0$/m.test(log), "merged focused log is not 63/63");
  return "63 passed, 0 failed";
});

check("expected-red and green browser runs record the pinned baseline and H1 source tip", () => {
  red = JSON.parse(readText(H1, `${PKG}/h1/red-harness.json`));
  green = JSON.parse(readText(H1, `${PKG}/h1/green-harness.json`));
  need(red.result.startsWith("EXPECTED RED"), `red result is ${red.result}`);
  need(green.result === "PASS", `green result is ${green.result}`);
  for (const evidence of [red, green]) {
    need(evidence.source.redBaselineCommit === BASELINE, "wrong red baseline commit");
    need(evidence.source.testedTipCommit === "12e63c997b361bcf4a2a7cf182756f978a300bd7", "wrong tested source tip");
    need(evidence.source.h0Commit === H0, "wrong H0 commit");
    need(evidence.browserErrors.length === 0, "browser errors were recorded");
  }
  return "expected-red baseline and green source provenance match; 0 browser errors";
});

check("all red and green browser checks pass on desktop and tablet with no page overflow", () => {
  for (const evidence of [red, green]) {
    need(evidence.runs.length === 2, "expected two viewport runs");
    const names = new Set(evidence.runs.map((run) => run.viewport.name));
    need(names.has("desktop-1280x800") && names.has("tablet-834x1112"), "desktop and tablet are required");
    for (const run of evidence.runs) {
      need(run.checks.length === (evidence === red ? 3 : 5), `${run.viewport.name} has ${run.checks.length} checks`);
      need(run.checks.every((item) => item.pass), `${run.viewport.name} contains a failed check`);
      const overflow = run.checks.find((item) => item.id === "no-document-horizontal-overflow");
      need(overflow?.overflow === false, `${run.viewport.name} has horizontal overflow`);
    }
  }
  return "3 red and 5 green checks per viewport; no horizontal page overflow";
});

check("all eight pinned captures match their recorded PNG dimensions and SHA-256", () => {
  const captures = [...red.screenshots, ...green.screenshots];
  need(captures.length === 8, `expected 8 captures, found ${captures.length}`);
  for (const shot of captures) {
    const bytes = blob(H1, `${PKG}/h1/${shot.file}`);
    need(bytes.toString("ascii", 1, 4) === "PNG", `${shot.file} is not a PNG`);
    need(bytes.readUInt32BE(16) === shot.viewport.width, `${shot.file} width differs`);
    need(bytes.readUInt32BE(20) === shot.viewport.height, `${shot.file} height differs`);
    need(sha256(bytes) === shot.sha256, `${shot.file} SHA-256 differs`);
    need(bytes.length === shot.bytes, `${shot.file} byte count differs`);
  }
  return "2 red and 6 green captures verified from H1 blobs";
});

check("pointer-lock guard is installed before navigation in the pinned harness", () => {
  const harness = readText(H1, `${PKG}/h1/n04-protection-curves.mjs`);
  const guard = harness.indexOf("requestPointerLock");
  const navigation = harness.indexOf("page.goto");
  need(guard >= 0 && navigation > guard, "pointer-lock guard does not precede page.goto");
  return "guard precedes navigation";
});

check("N-04 remains partial and unticked in the H1 register and generated catalogue", () => {
  register = readText(H1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const line = register.split(/\r?\n/).find((entry) => /^- \[[ x]\] \*\*N-04 /.test(entry));
  need(line, "N-04 register row is absent");
  need(line.startsWith("- [ ]") && line.includes("State: partial"), "N-04 is ticked or not partial");
  need(line.includes(`${PKG}/h1/steps/N-04.md`), "N-04 row does not cite its H1 proof");
  catalogue = JSON.parse(readText(H1, "public/industry-coverage/catalogue.json"));
  const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-04");
  need(item?.state === "partial" && item.checked === false, "catalogue N-04 state differs");
  return "register and catalogue both partial, unchecked";
});

check("H1 step names commits, scope, run counts and remaining electrical limits", () => {
  steps = readText(H1, `${PKG}/h1/steps/N-04.md`);
  for (const value of [H0, "12e63c997b361bcf4a2a7cf182756f978a300bd7", BASELINE, "N-04 remains partial and unchecked", "time-current coordination", "earth fault loop impedance", "production, native or hardware claim"]) {
    need(steps.includes(value), `steps file omits ${value}`);
  }
  return `${PKG}/h1/steps/N-04.md`;
});

check("H1 commit has no whitespace errors and walkthrough records N-04", () => {
  const walk = readText(H1, "walkthrough.md");
  need(walk.includes("## [N-04] Supplied protection curve revision record"), "N-04 walkthrough entry missing");
  git(["show", "--check", "--oneline", H1], { stdio: "pipe" });
  return "N-04 walkthrough entry present; git show --check passed";
});

console.log(`\n${failures ? "FAIL" : "PASS"} ${checks.length - failures}/${checks.length} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
