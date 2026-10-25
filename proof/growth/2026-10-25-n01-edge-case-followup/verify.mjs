// Commit-pinned verification for the N-01 partial follow-up.
// All reviewed files and captures are read from the pinned git commits.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..", "..");
const pkg = "proof/growth/2026-10-25-n01-edge-case-followup";
const review = "d7e6f80ad1071565f5b0361028a2a0c78571339f";
const h0 = "540f23b0fd13a0085ef4ecc054b47c2d7065c478";
const h1 = "472fb4d725e1195a1c8c4ef32ce6948e52f3ca44";
const code = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalCircuitRename.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/singleLineDiagram.ts",
  "src/studio/industries/electrical/singleLineDiagram.test.ts",
];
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

function isAncestor(a, b) {
  git(["merge-base", "--is-ancestor", a, b], { stdio: "ignore" });
  return true;
}

check("review, H0, and H1 commits exist in order", () => {
  for (const commit of [review, h0, h1]) git(["rev-parse", "--verify", `${commit}^{commit}`]);
  isAncestor(review, h0);
  isAncestor(h0, h1);
  return `review ${review.slice(0, 8)} -> H0 ${h0.slice(0, 8)} -> H1 ${h1.slice(0, 8)}`;
});

check("N-01 source files are unchanged between H0 and H1", () => {
  for (const path of code) {
    const before = git(["rev-parse", `${h0}:${path}`]).toString();
    const after = git(["rev-parse", `${h1}:${path}`]).toString();
    need(before === after, `${path} changed after H0`);
  }
  return `${code.length} files match`;
});

const green = JSON.parse(read(h1, `${pkg}/browser/N-01-green.json`));
check("headless browser journey passes at desktop and tablet with zero errors", () => {
  need(green.result === "PASS" && green.headless === true, "green run did not pass headlessly");
  need(green.source?.commit === h0, `browser source is ${green.source?.commit}`);
  need(green.browserErrors.length === 0, `${green.browserErrors.length} browser errors`);
  need(green.httpErrors.length === 0, `${green.httpErrors.length} HTTP errors`);
  need(green.runs.length === 2, `${green.runs.length} viewport runs`);
  for (const [run, width, height] of [[green.runs[0], 1280, 800], [green.runs[1], 834, 1112]]) {
    need(run.viewport.width === width && run.viewport.height === height, `${run.name} has the wrong viewport`);
    need(run.checks.length === 5 && run.checks.every((item) => item.pass), `${run.name} did not pass all five checks`);
  }
  return "10 checks, 2 viewports, 0 browser or HTTP errors";
});

check("green screenshot bytes match the pinned hashes and viewport dimensions", () => {
  need(green.screenshots.length === 8, `${green.screenshots.length} captures`);
  for (const shot of green.screenshots) {
    const data = blob(h1, `${pkg}/browser/${shot.file}`);
    need(data.toString("ascii", 1, 4) === "PNG", `${shot.file} is not a PNG`);
    need(data.readUInt32BE(16) === shot.width && data.readUInt32BE(20) === shot.height, `${shot.file} dimensions differ`);
    need(sha256(data) === shot.sha256, `${shot.file} hash differs`);
  }
  return `${green.screenshots.length} captures at required viewports`;
});

check("expected-red browser baselines recorded the pre-fix defects", () => {
  for (const file of ["N-01-red.json", "N-01-diagram-red.json"]) {
    const result = JSON.parse(read(h1, `${pkg}/browser/${file}`));
    need(result.result.startsWith("EXPECTED_RED"), `${file} result is ${result.result}`);
    need(result.headless === true && result.browserErrors.length === 0 && result.httpErrors.length === 0, `${file} has browser or HTTP errors`);
    need(result.runs.length === 2, `${file} did not cover both viewports`);
  }
  return "rename and diagram defects reproduced on the pre-fix tree";
});

check("unit, source, planning, and typecheck logs record their results", () => {
  const red = read(h1, `${pkg}/h0/red-before.log`);
  const focused = read(h1, `${pkg}/h0/green-targeted.log`);
  const source = read(h1, `${pkg}/h1/source-tests.log`);
  const planning = read(h1, `${pkg}/h1/planning-tests.log`);
  const types = read(h1, `${pkg}/h1/typecheck.log`);
  need(red.includes("EXPECTED_RED_EXIT_CODE=1"), "expected-red unit exit is missing");
  need(focused.includes("INFO tests 8") && focused.includes("INFO pass 8") && focused.includes("INFO fail 0"), "focused unit run did not pass 8/8");
  need(source.includes("INFO tests 202") && source.includes("INFO pass 202") && source.includes("INFO fail 0") && source.includes("EXIT_CODE=0"), "source suite did not pass 202/202");
  need(planning.includes("# tests 34") && planning.includes("# pass 34") && planning.includes("# fail 0") && planning.includes("EXIT_CODE=0"), "planning tests did not pass 34/34");
  need(types.includes("EXIT_CODE=0"), "typecheck did not exit 0");
  return "red-first; 8/8 focused; 202/202 source; 34/34 planning; typecheck 0";
});

check("register and generated catalogue keep N-01 partial and unticked", () => {
  const register = read(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const row = register.split(/\r?\n/).find((line) => line.startsWith("- [") && line.includes("**N-01 "));
  need(row && row.startsWith("- [ ]") && row.includes("State: partial"), "N-01 is checked or not partial");
  need(row.includes(`${pkg}/steps/N-01.md`) && row.includes("Code commits: 98db88db, 53c11e22, 45663577"), "N-01 does not cite its current code commit and steps");
  const validation = JSON.parse(read(h1, "planning/professional-coverage/validation.json"));
  const catalogue = JSON.parse(read(h1, "public/industry-coverage/catalogue.json"));
  const item = catalogue.categories.flatMap((category) => category.items).find((entry) => entry.id === "N-01");
  need(item && item.state === "partial" && item.checked === false, "generated catalogue does not show partial N-01");
  need(validation.verifiedRequirements === 56, `validation count is ${validation.verifiedRequirements}`);
  return `partial, unchecked, verified count ${validation.verifiedRequirements}`;
});

check("steps cite acceptance, review and H0 commits, and the remaining limits", () => {
  const steps = read(h1, `${pkg}/steps/N-01.md`);
  const requirement = "Circuit identity is consistent across drawings and schedules.";
  need(steps.includes(requirement), "acceptance sentence is absent");
  for (const commit of [review, h0]) need(steps.includes(commit), `steps omit ${commit}`);
  need(steps.includes("## Remaining limits") && steps.includes("N-01 remains partial"), "remaining boundary is absent");
  return `${pkg}/steps/N-01.md`;
});

console.log(`\n${failures ? "FAIL" : "PASS"} ${checks.length - failures}/${checks.length} checks, ${failures} failures`);
process.exitCode = failures ? 1 : 0;
