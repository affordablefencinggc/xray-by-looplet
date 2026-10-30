import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const branch = "feature/electrical-n10-wave29-reproof";
const integrationPin = "2afdefae51ec4ae9968b7d6c44fdd903b9d08480";
const pin = "a7722dd61b3199ebc79610fbb1ef9ce44af9d699";
const review = execFileSync("git", ["rev-parse", "cb536986"], { cwd: root, encoding: "utf8" }).trim();
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/industryDrafts.css",
];
const mode = process.argv[2];
assert.ok(mode === "baseline" || mode === "current", "Usage: node switch-source.mjs baseline|current");
const suffix = process.argv[3] || "r1";
assert.match(suffix, /^[a-z0-9-]+$/);
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);
assert.equal(execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), pin,
  "Run both browser phases before committing this proof package.");
assert.equal(execFileSync("git", ["merge-base", integrationPin, review], { cwd: root, encoding: "utf8" }).trim(),
  execFileSync("git", ["rev-parse", review], { cwd: root, encoding: "utf8" }).trim(),
  "The expected-red review parent must be an ancestor of the tested checkout commit.");

const from = mode === "baseline" ? pin : review;
const to = mode === "baseline" ? review : pin;
const bytesAt = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const before = [];
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = bytesAt(from, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"),
    path + " does not match expected source " + from);
  before.push({ path, sha256: sha(actual) });
}
for (const path of files) writeFileSync(resolve(root, path), bytesAt(to, path));
const after = files.map(path => {
  const actual = readFileSync(resolve(root, path));
  const expected = bytesAt(to, path);
  assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), expected.toString("utf8").replace(/\r\n/g, "\n"),
    "Post-switch source mismatch for " + path);
  return { path, sha256: sha(actual), sourceBlobSha256: sha(expected), matches: true };
});

const changed = execFileSync("git", ["diff", "--name-only", pin, "--", ...files], { cwd: root, encoding: "utf8" })
  .trim().split(/\r?\n/).filter(Boolean).sort();
const expectedChanged = mode === "baseline"
  ? files.filter(path => sha(bytesAt(pin, path)) !== sha(bytesAt(review, path))).sort()
  : [];
assert.deepEqual(changed, expectedChanged, "Only the listed source files may differ from the tested checkout commit.");

const out = resolve(root, "proof/growth/2026-10-30-electrical-n10-wave29-reproof",
  mode === "baseline" ? "h4/expected-red-source-switch-" + suffix + ".json" : "h4/current-source-restore-" + suffix + ".json");
assert.equal(existsSync(out), false, "Refusing to overwrite " + out);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({
  schema: "xray.n10-source-switch/v1",
  mode,
  branch,
  testedIntegrationPin: integrationPin,
  testedCheckoutCommit: pin,
  noTelecomReviewBaseline: review,
  sourceBeforeCommit: from,
  sourceAfterCommit: to,
  startedAt: new Date().toISOString(),
  changedTrackedPathsFromIntegration: changed,
  before: before.map(item => ({ path: item.path, sha256: item.sha256 })),
  after,
  note: mode === "baseline"
    ? "For expected-red only, these five UI/form/result/style files were copied byte-for-byte from the reviewed parent that predates N-10. The integration commit and all other files stayed in place. No source change is committed."
    : "The five UI/form/result/style files were restored byte-for-byte from the tested checkout commit. No tracked source diff remains.",
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, from, to, changed, output: out }, null, 2));



