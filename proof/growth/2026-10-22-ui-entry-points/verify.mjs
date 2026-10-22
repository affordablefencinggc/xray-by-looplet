import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-ui-entry-points";
const codeCommit = "4e0cad75e791a8f5158c502d5720df9888f0f5d0";
const proofCommit = "6da1e7cdd3eb39b8af1c1e46365bfc7c555e0b66";
const stepsPath = packageRel + "/steps/UI-ENTRY.md";
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const images = runNames.flatMap((run) => ["01-multi-page-manage-open.png", "02-single-page-manage-after-click.png", "03-export-in-first-block.png"].map((name) => `${packageRel}/runs/${run}/${name}`));
const checks = [];
let failures = 0;
function check(id, fn) {
  try { fn(); checks.push({ id, pass: true }); }
  catch (error) { checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) }); failures += 1; }
}
const run = (command, args, options = {}) => execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 300_000, ...options });
const gitText = (args) => run("git", args).replace(/\r\n/g, "\n").trim();
const gitBytes = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: repoRoot, maxBuffer: 64 * 1024 * 1024 });
const showText = (commit, path) => gitText(["show", commit + ":" + path]);
const subject = (commit) => gitText(["show", "-s", "--format=%s", commit]);
const names = (commit) => gitText(["show", "--name-only", "--format=", commit]).split("\n").filter(Boolean).sort();
const rootText = (path) => readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };
const evidence = JSON.parse(showText(proofCommit, packageRel + "/browser/ui-entry-points.json"));

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "feat(ui): open Manage sheets for multi-page drawings and put Export sheet as PDF in the first block of Drawing sheets");
  assert.deepEqual(names(codeCommit).filter((path) => !path.startsWith(packageRel + "/")), ["src/studio/Studio.tsx", "src/studio/architect/ArchitectSheets.tsx"]);
  assert.ok(isAncestor(codeCommit, proofCommit));
  assert.match(showText(codeCommit, "src/studio/Studio.tsx"), /open=\{\(activeDocument\?\.pageCount \?\? 1\) > 1\}/);
  assert.match(showText(codeCommit, "src/studio/architect/ArchitectSheets.tsx"), /Export sheet as PDF/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/architect/ArchitectSheets.tsx"), /Export sheet as PDF/, "the parent had only the lower button");
  assert.equal(rootText("src/studio/Studio.tsx").includes("Manage sheets: rename, archive, recover, group"), true);
});

check("gates", () => {
  assert.match(showText(codeCommit, packageRel + "/h0/src-tests.log"), /^EXIT=0$/m);
  assert.match(showText(codeCommit, packageRel + "/h0/typecheck.log"), /^EXIT=0$/m);
  assert.match(showText(proofCommit, packageRel + "/smoke/smoke-all-screens.log"), /90 screens visited; 0 problem\(s\)\./);
});

check("browser-evidence", () => {
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(codeCommit, evidence.source.commit), "the harness ran on or after the code commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["multi-page-manage-sheets-open", "single-page-manage-sheets-one-click", "export-sheet-as-pdf-in-first-block"], entry.name);
    const [multi, single, exp] = entry.checks;
    const vp = entry.viewport;
    assert.ok(multi.archive.y + multi.archive.height <= vp.height && multi.archive.x + multi.archive.width <= vp.width, "Archive is inside the viewport");
    assert.match(multi.summary, /rename, archive, recover, group/);
    assert.match(single.summary, /rename, archive, recover, group/);
    assert.ok(exp.button.y + exp.button.height <= vp.height && exp.button.x + exp.button.width <= vp.width, "Export sheet as PDF is inside the viewport");
    assert.equal(exp.file, "A-101.pdf"); assert.ok(exp.bytes > 5000);
    assert.equal(entry.screenshots.length, 3);
    for (const shot of entry.screenshots) {
      assert.ok(images.includes(packageRel + "/" + shot.file));
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
    for (const file of entry.files) assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + file.file)), file.sha256);
  }
  assert.match(showText(proofCommit, packageRel + "/browser/ui-entry-points.log"), /UI entry-point acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("where-to-see-it-updated", () => {
  const where = showText(proofCommit, "planning/WHERE-TO-SEE-IT.md");
  assert.match(where, /"Manage sheets: rename, archive, recover, group" is already open/);
  assert.match(where, /"Export sheet as PDF" is in the first block beside Add drawing sheet/);
  assert.match(where, /Z-13 Release notes and capability contract/);
  const paths = [...where.matchAll(/(proof\/growth\/[^\s|]+\.png)/g)].map((match) => match[1]);
  const tracked = new Set(gitText(["ls-tree", "-r", "--name-only", proofCommit]).split("\n"));
  assert.ok(paths.length >= 46);
  for (const path of paths) assert.ok(tracked.has(path), "capture listed but not tracked: " + path);
});

check("record-and-addendum-scope", () => {
  assert.match(showText(proofCommit, stepsPath), /Where to see it \(click path\)/);
  assert.match(showText(proofCommit, stepsPath), /Jev review pending/);
  assert.match(rootText(stepsPath), new RegExp(proofCommit));
  assert.match(rootText("walkthrough.md"), new RegExp("Proof commit: `" + proofCommit + "`"));
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs"];
  for (const path of [...new Set([...scoped, ...untracked])]) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

console.log(JSON.stringify({ result: failures ? "FAIL" : "PASS", checks: checks.length, failures, source: { codeCommit, proofCommit, proofSubject: subject(proofCommit) }, checksList: checks }, null, 2));
process.exitCode = failures ? 1 : 0;
