// B-12 fix, unit level (wk-b12fix, 2026-11-05): break each of the four new guards on purpose, one at a time, run the new suite, and require exactly the tests of that
// guard to go red; then restore the file byte for byte. The same four single-line breaks the browser expected-red runs use (browser/b12-model-stores-fix.mjs).
//   node unit/unit-expect-red.mjs            (run from the repository root; needs a clean src)
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), repoRoot = resolve(here, "..", "..", "..", "..");
const SUITE = "src/studio/modelReviewConcurrency.test.ts";
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const sha = (b) => createHash("sha256").update(b).digest("hex");
const BREAKS = {
  issues: { file: "src/studio/modelReviewConcurrency.ts", find: "    stored = raw === null ? [] : parseModelIssueArchive(raw, projectId);", replace: "    stored = [...shown]; void raw; /* B12-RED */",
    red: ["issues: a stale window's new issue is added", "issues: a comment from a stale window keeps", "issues: a status change from a stale window keeps", "issues: unreadable stored bytes are never replaced"] },
  revisions: { file: "src/studio/modelReviewConcurrency.ts", find: "    stored = raw === null ? [] : parseModelRevisionArchive(raw, projectId, sceneId);", replace: "    stored = [...shown]; void raw; /* B12-RED */",
    red: ["revisions: a stale window's saved revision is added", "revisions: unreadable stored bytes are never replaced"] },
  presentation: { file: "src/studio/modelReviewConcurrency.ts", find: "      if (basedOn === null || modelPresentationArchive(current) !== modelPresentationArchive(basedOn)) return { saved: false, current };", replace: "      /* B12-RED */",
    red: ["presentation: a stale window's comment is refused", "presentation: a stale window's typed decision is refused", "presentation: starting one from a window that saw none", "presentation: with nothing newer the write goes through"] },
  appearance: { file: "src/studio/buildingAppearance.ts", find: "  throwIfChangedInAnotherWindow(storage, key, APPEARANCE_CHANGED_ELSEWHERE);", replace: "  /* B12-RED */",
    red: ["appearance: a stale window's change is refused", "appearance: with nothing newer every save goes through", "appearance: a window that read an empty store is refused"] },
};
const runSuite = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", SUITE], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26 });
  const lines = (r.stdout + r.stderr).split(/\r?\n/);
  const not = lines.filter((l) => /^not ok \d+ - /.test(l)).map((l) => l.replace(/^not ok \d+ - /, ""));
  const ok = lines.filter((l) => /^ok \d+ - /.test(l)).map((l) => l.replace(/^ok \d+ - /, ""));
  return { status: r.status, failed: not, passed: ok, totals: lines.filter((l) => /^# (tests|pass|fail) /.test(l)).join(", ") };
};

const out = { schema: "xray.b12fix.unit-expect-red/v1", commit: git(["rev-parse", "HEAD"]), startedAt: new Date().toISOString(), runs: [] };
assert.equal(git(["status", "--porcelain", "--", "src"]), "", "src must be clean before the breaks");
const green = runSuite(); out.green = { status: green.status, totals: green.totals, failed: green.failed };
assert.equal(green.status, 0, "the suite is green before any break");
let failure = null;
for (const [name, spec] of Object.entries(BREAKS)) {
  const path = join(repoRoot, spec.file), original = readFileSync(path), text = original.toString("utf8");
  try {
    assert.equal(text.split(spec.find).length - 1, 1, "the break target must occur exactly once in " + spec.file);
    writeFileSync(path, text.replace(spec.find, () => spec.replace), "utf8");
    const r = runSuite();
    const unexpected = r.failed.filter((f) => !spec.red.some((p) => f.startsWith(p)));
    const missing = spec.red.filter((p) => !r.failed.some((f) => f.startsWith(p)));
    out.runs.push({ break: name, file: spec.file, status: r.status, totals: r.totals, failed: r.failed, unexpectedFailures: unexpected, expectedButGreen: missing });
    console.log(name + ": " + r.totals + (unexpected.length || missing.length ? "  MISMATCH" : "  exactly the expected tests red"));
    assert.deepEqual(unexpected, [], name + ": no test outside the guard's own may fail");
    assert.deepEqual(missing, [], name + ": every test of the guard must fail");
  } catch (e) { failure = failure ?? (e instanceof Error ? e.message : String(e)); }
  finally {
    writeFileSync(path, original);
    const r = out.runs.at(-1);
    if (r && r.break === name) r.restore = { sha256Equal: sha(readFileSync(path)) === sha(original), hashObject: git(["hash-object", spec.file]), headBlob: git(["rev-parse", "HEAD:" + spec.file]) };
  }
}
out.diffStatAfter = git(["diff", "--stat", "--", "src"]);
out.result = failure ? "FAIL: " + failure : out.runs.every((r) => r.restore?.sha256Equal && r.restore.hashObject === r.restore.headBlob) && out.diffStatAfter === "" ? "UNIT-RED-CONFIRMED-AND-RESTORED" : "RESTORE-NOT-CONFIRMED";
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, "unit-expect-red.json"), JSON.stringify(out, null, 2).replace(/[^\x00-\x7F]/g, "?") + "\n");
console.log(out.result);
process.exitCode = out.result === "UNIT-RED-CONFIRMED-AND-RESTORED" ? 0 : 1;
