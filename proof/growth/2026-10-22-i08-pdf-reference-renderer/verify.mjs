import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-i08-pdf-reference-renderer";
const proofCommit = "7afa06a8bd07327be59b775b5d678ab861b8c4fe";
const stepsPath = packageRel + "/steps/I-08.md";
const evidencePath = packageRel + "/browser/i08-pdf-export.json";
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const images = runNames.flatMap((run) => ["01-drawing-sheets-export-button.png", "02-after-export.png", "reference-render.png"].map((name) => `${packageRel}/runs/${run}/${name}`));
const pdfs = runNames.map((run) => `${packageRel}/runs/${run}/A-101.pdf`);
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/index.html", "public/industry-coverage/catalogue.json", "public/industry-coverage/requirements.csv", "walkthrough.md",
  packageRel + "/browser/i08-pdf-export.json", packageRel + "/browser/i08-pdf-export.log", packageRel + "/browser/i08-pdf-export.mjs",
  packageRel + "/verify/read_pdf.py", stepsPath, packageRel + "/tests/coverage-tests.log", ...images, ...pdfs,
].sort();
const checks = [];
let failures = 0;
function check(id, fn) {
  try { fn(); checks.push({ id, pass: true }); }
  catch (error) { checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) }); failures += 1; }
}
const run = (command, args, options = {}) => execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 128 * 1024 * 1024, timeout: 300_000, ...options });
const gitText = (args) => run("git", args).replace(/\r\n/g, "\n").trim();
const gitBytes = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: repoRoot, maxBuffer: 128 * 1024 * 1024 });
const showText = (commit, path) => gitText(["show", commit + ":" + path]);
const subject = (commit) => gitText(["show", "-s", "--format=%s", commit]);
const names = (commit) => gitText(["show", "--name-only", "--format=", commit]).split("\n").filter(Boolean).sort();
const rootText = (path) => readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };
const MM_TO_PT = 72 / 25.4;

const evidence = JSON.parse(showText(proofCommit, evidencePath));
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const registerRows = new Map(catalogue.categories.flatMap((category) => category.items).map((item) => [item.id, item]));

check("no-application-code-changed", () => {
  assert.equal(subject(proofCommit), "proof(i08): the exported vector PDF read and rendered by MuPDF at both viewports; I-08 stays partial");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !path.startsWith("src/")), "the proof commit changes no source");
  assert.ok(isAncestor(evidence.source.commit, proofCommit));
  assert.deepEqual(gitText(["diff", "--name-only", evidence.source.commit, proofCommit, "--", "src/studio/architect/sheets.ts", "src/studio/architect/ArchitectSheets.tsx"]), "", "the sheet export sources did not change between the browser run and the proof commit");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.i08.pdf-export/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["pdf-read-by-mupdf", "no-error-shown"]);
    const pdf = entry.checks[0];
    assert.match(pdf.reader, /^PyMuPDF /);
    assert.equal(pdf.pages, 1); assert.equal(pdf.pointsOutsidePage, 0); assert.equal(pdf.softMasks, 0);
    assert.ok(Math.abs(pdf.width - 420 * MM_TO_PT) <= 0.2 && Math.abs(pdf.height - 297 * MM_TO_PT) <= 0.2);
    assert.deepEqual(pdf.fonts, ["Helvetica"]); assert.equal(pdf.fontEmbedded, false);
    assert.ok(pdf.renderedInkFraction > 0.02 && pdf.renderedInkFraction < 0.4);
    for (const shot of entry.screenshots) {
      assert.ok(images.includes(packageRel + "/" + shot.file), "unexpected image " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
    for (const file of entry.files) assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + file.file)), file.sha256, file.file + " bytes differ from the evidence");
  }
  assert.match(showText(proofCommit, packageRel + "/browser/i08-pdf-export.log"), /I-08 reference-renderer acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("reference-renderer-rerun-on-committed-pdfs", () => {
  const dir = mkdtempSync(join(tmpdir(), "xray-i08-verify-"));
  for (const runName of runNames) {
    const path = join(dir, runName + ".pdf");
    writeFileSync(path, gitBytes(proofCommit, `${packageRel}/runs/${runName}/A-101.pdf`));
    const pdf = JSON.parse(run("python", ["-I", resolve(packageDir, "verify", "read_pdf.py"), path]).trim().split("\n").at(-1));
    assert.equal(pdf.pages, 1);
    assert.ok(Math.abs(pdf.width - 420 * MM_TO_PT) <= 0.2);
    assert.equal(pdf.pointsOutsidePage, 0);
    assert.ok(pdf.horizontalLengths.some((len) => Math.abs(len - 9000 / 50 * MM_TO_PT) <= 0.05), "the 9000 mm wall at 1:50");
    assert.ok(pdf.horizontalLengths.some((len) => Math.abs(len - 5000 / 50 * MM_TO_PT) <= 0.05), "the 5 m scale bar at 1:50");
    assert.match(pdf.text, /A-101/); assert.match(pdf.text, /STUDIO/); assert.ok(pdf.text.includes("²"));
    assert.equal(pdf.softMasks, 0);
  }
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
});

check("row-stays-partial-with-open-items-named", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*I-08\b[^\n]*$/m);
  assert.ok(row, "missing I-08");
  assert.equal(row[1], " ", "I-08 is not ticked");
  assert.match(row[0], /State: partial/);
  assert.match(row[0], /Reference renderer added 2026-10-22/);
  assert.match(row[0], /Remaining: the fonts are the standard-14 Helvetica face and are not embedded/);
  assert.match(row[0], /POST-V1-BACKLOG/);
  assert.match(row[0], /proof\/growth\/2026-10-22-i08-pdf-reference-renderer\/steps\/I-08\.md/);
  assert.equal(registerRows.get("I-08").state, "partial");
  assert.equal(registerRows.get("I-08").checked, false);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# I-08 - the exported vector PDF checked by a reference renderer$/m);
  assert.match(proofRecord, /Where to see it \(click path\)/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /I-08 exported vector PDF checked by a reference renderer \(row stays partial\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs"];
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

console.log(JSON.stringify({
  result: failures ? "FAIL" : "PASS", checks: checks.length, failures,
  source: { browserRunCommit: evidence.source.commit, proofCommit, proofSubject: subject(proofCommit) },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { "I-08": "partial, unticked" },
  checksList: checks,
}, null, 2));
process.exitCode = failures ? 1 : 0;
