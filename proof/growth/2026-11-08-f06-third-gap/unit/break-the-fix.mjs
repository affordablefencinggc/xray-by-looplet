// Breaks the F-06 third-gap fix on purpose, one line at a time, runs the three ITP suites on each broken copy and
// requires the failing tests to equal the prediction written below BEFORE the run. The fixed file is then written back
// byte for byte and its git blob hash is compared with the committed one.
// Run from the repository root: node proof/growth/2026-11-08-f06-third-gap/unit/break-the-fix.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const FILE = "src/studio/industries/construction/inspectionTestPlan.ts";
const SUITES = [
  "src/studio/industries/construction/inspectionHoldOrder.test.ts",
  "src/studio/industries/construction/inspectionTestPlan.test.ts",
  "src/studio/industries/construction/constructionItpForm.test.ts",
];
const OUT = "proof/growth/2026-11-08-f06-third-gap/unit";
const COMMITTED_BLOB = execFileSync("git", ["rev-parse", `HEAD:${FILE}`], { encoding: "utf8" }).trim();

// Test numbers are the TAP order of the three suites run in this order (see green-after-fix.log): 19, 20 and 21 are the three third-gap tests.
const BREAKS = {
  "release-time-of-the-most-recent-hold-again": {
    why: "the release time kept is that of the most recent hold in the plan, as before the fix",
    find: "if (releasedHoldAt === null || moment(step.release!.releasedAt) > moment(releasedHoldAt)) {",
    replace: "if (true) {",
    predicted: [19, 20, 21],
  },
  "latest-release-chosen-as-text": {
    why: "the latest release is chosen by comparing the times as text, not as moments",
    find: "moment(step.release!.releasedAt) > moment(releasedHoldAt)) {",
    replace: "step.release!.releasedAt > releasedHoldAt) {",
    predicted: [20],
  },
  "earliest-release-kept": {
    why: "the earliest release time is kept instead of the latest",
    find: "moment(step.release!.releasedAt) > moment(releasedHoldAt)) {",
    replace: "moment(step.release!.releasedAt) < moment(releasedHoldAt)) {",
    predicted: [17, 19, 20, 21],
  },
};

const original = readFileSync(FILE);
const originalText = original.toString("utf8");
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const results = {};
let allConfirmed = true;
try {
  for (const [name, b] of Object.entries(BREAKS)) {
    if (originalText.split(b.find).length !== 2) throw new Error(`break ${name}: the line to break is not unique`);
    writeFileSync(FILE, originalText.replace(b.find, () => b.replace));
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...SUITES], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
    const log = `${run.stdout}${run.stderr}`;
    writeFileSync(`${OUT}/red-fix-broken-${name}.log`, log);
    const failing = [...log.matchAll(/^not ok (\d+) - (.*)$/gm)].map((m) => Number(m[1]));
    const confirmed = JSON.stringify(failing) === JSON.stringify(b.predicted);
    if (!confirmed) allConfirmed = false;
    results[name] = { why: b.why, predicted: b.predicted, failing, confirmed, exitStatus: run.status };
  }
} finally {
  writeFileSync(FILE, original);
}
const after = readFileSync(FILE);
const blob = execFileSync("git", ["hash-object", FILE], { encoding: "utf8" }).trim();
const restored = { sha256Before: sha(original), sha256After: sha(after), blobAfter: blob, blobCommitted: COMMITTED_BLOB, equal: sha(original) === sha(after) && blob === COMMITTED_BLOB };
const summary = { file: FILE, results, restored, allConfirmed, diffStatSrcAfter: execFileSync("git", ["diff", "--stat", "--", "src"], { encoding: "utf8" }).trim() };
writeFileSync(`${OUT}/breaks.json`, JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
process.exit(allConfirmed && restored.equal && summary.diffStatSrcAfter === "" ? 0 : 1);
