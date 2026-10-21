import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-d13-batch-issue-sets";
const proofCommit = "81f27591cb9efb53ea820e323a19e9a8b829737a";
const stepsPath = packageRel + "/steps/D-13.md";
const evidencePath = packageRel + "/browser/d13-issue-sets.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-managed-order", "02-review", "03-stale-review", "04-issued", "05-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d13-issue-sets.json",
  packageRel + "/browser/d13-issue-sets.log",
  packageRel + "/browser/d13-issue-sets.mjs",
  ...runNames.flatMap((run) => ["Courtyard studio demonstration REV A 2026-10-21.pdf"].map((name) => `${packageRel}/runs/${run}/${name}`)),
  stepsPath,
  packageRel + "/tests/coverage-tests.log",
  ...captures,
  "walkthrough.md",
].sort();
const checks = [];
let failures = 0;

function check(id, fn) {
  try {
    fn();
    checks.push({ id, pass: true });
  } catch (error) {
    checks.push({ id, pass: false, error: error instanceof Error ? error.message : String(error) });
    failures += 1;
  }
}

const run = (command, args, options = {}) => execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 300_000, ...options });
const gitText = (args) => run("git", args).replace(/\r\n/g, "\n").trim();
const gitBytes = (commit, path) => execFileSync("git", ["show", commit + ":" + path], { cwd: repoRoot, maxBuffer: 64 * 1024 * 1024 });
const showText = (commit, path) => gitText(["show", commit + ":" + path]);
const subject = (commit) => gitText(["show", "-s", "--format=%s", commit]);
const names = (commit) => gitText(["show", "--name-only", "--format=", commit]).split("\n").filter(Boolean).sort();
const rootText = (path) => readFileSync(resolve(repoRoot, path), "utf8").replace(/\r\n/g, "\n").trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };

const evidence = JSON.parse(showText(proofCommit, evidencePath));
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const validation = JSON.parse(showText(proofCommit, "planning/professional-coverage/validation.json"));
const crosswalk = showText(proofCommit, "planning/professional-coverage/audit-crosswalk.test.mjs");
const report = showText(proofCommit, "public/industry-coverage/index.html");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const catalogueItems = catalogue.categories.flatMap((category) => category.items);
const registerRows = new Map(catalogueItems.map((item) => [item.id, item]));
const checklistRows = [...checklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm)]
  .map((match) => ({ checked: match[1] === "x", id: match[2], state: match[3] }));

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(d13): tick batch printing and issue sets with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d13.issue-sets/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["managed-order", "review-in-managed-order", "stale-review-refused", "issued-pdf", "issue-recorded-and-persisted"], entry.name);
    assert.equal(entry.screenshots.length, 5, entry.name);
    assert.deepEqual(entry.checks.find((item) => item.id === "managed-order").rows.map((row) => row.split(" ")[0]), ["A-101", "S-003", "S-002"]);
    const review = entry.checks.find((item) => item.id === "review-in-managed-order");
    assert.deepEqual(review.clickOrder, ["S-002", "A-101"]);
    assert.match(review.reviewed[0], /^A-101/); assert.match(review.reviewed[1], /^S-002/);
    assert.match(review.text, /Purpose: For tender/);
    assert.match(entry.checks.find((item) => item.id === "stale-review-refused").alert, /design changed after this review/);
    const issued = entry.checks.find((item) => item.id === "issued-pdf");
    assert.equal(issued.pages.length, 3);
    assert.deepEqual(issued.pages.map((p) => p.size), [[595, 842], [1191, 842], [1191, 842]]);
    assert.match(issued.pages[0].text, /DRAWING ISSUE REGISTER/);
    assert.match(issued.pages[0].text, /Purpose: For tender/);
    const bytes = gitBytes(proofCommit, `${packageRel}/runs/${entry.name}/${issued.file}`);
    assert.equal(sha256(bytes), issued.pdfSha256, "the committed PDF is the one the run recorded");
    assert.ok(bytes.subarray(0, 5).toString("latin1") === "%PDF-");
    assert.deepEqual(entry.checks.find((item) => item.id === "issue-recorded-and-persisted").recorded, [{ purpose: "For tender", rev: "A", sheets: ["A-101|A-101", "S-002|Drawing sheet 2"] }]);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("live-pdf-reading", () => {
  // Re-read the committed issued PDF in a child process: register page first, sheets in managed order, the unselected sheet absent.
  const script = `
    import { readFileSync } from "node:fs";
    import { pathToFileURL } from "node:url";
    const pdfjs = await import(pathToFileURL(process.argv[2]).href);
    const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(process.argv[3])), useSystemFonts: true }).promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) { const page = await doc.getPage(i); out.push((await page.getTextContent()).items.map((t) => t.str).join(" ")); }
    console.log(JSON.stringify(out));`;
  const dir = mkdtempSync(join(tmpdir(), "d13-verify-"));
  writeFileSync(join(dir, "read.mjs"), script);
  writeFileSync(join(dir, "issue.pdf"), gitBytes(proofCommit, `${packageRel}/runs/desktop-1280x800/Courtyard studio demonstration REV A 2026-10-21.pdf`));
  const pages = JSON.parse(run(process.execPath, [join(dir, "read.mjs"), resolve(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs"), join(dir, "issue.pdf")]).trim());
  assert.equal(pages.length, 3);
  assert.ok(pages[0].indexOf("A-101") >= 0 && pages[0].indexOf("A-101") < pages[0].indexOf("S-002"), "the register lists A-101 before S-002");
  assert.ok(!pages.some((text) => text.includes("S-003")), "S-003 is not in the issued PDF");
  assert.ok(pages[1].includes("A-101") && pages[2].includes("S-002"), "sheet pages follow in order");
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d13-issue-sets.log"), /D-13 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-13\b[^\n]*$/m);
  assert.ok(row, "missing D-13 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d13-batch-issue-sets\/steps\/D-13\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 29);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 0);
  assert.equal(checklistRows.filter((row) => row.checked).length, 29);
  assert.match(checklist, /119 \/ 375 state coverage = 29 verified \+ 90 partial\*\*; planned 1, gaps 235, in-progress 0, dependency-blocked 19, failed 1, not-assessed 0\./);
  assert.equal(validation.verifiedRequirements, 29);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 29\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04", "D-05", "D-06", "D-07", "D-08", "D-09", "D-10", "D-13"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 29);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 0);
  const d13 = registerRows.get("D-13");
  assert.equal(d13.state, "verified");
  assert.equal(d13.checked, true);
  assert.ok(d13.evidence.includes(stepsPath));
  assert.match(report, /<strong>29<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /0<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-13 - batch printing and issue sets$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-13 batch printing and issue sets proven, 28 to 29 verified/);
  assert.match(h1Walkthrough, /29 \/ 375 \(7\.7%\)/);
  assert.match(currentSteps, new RegExp(proofCommit));
  assert.match(currentSteps, /Commit-pinned verification/);
  assert.match(currentWalkthrough, new RegExp("Proof commit: `" + proofCommit + "`"));
  assert.match(currentWalkthrough, /verification\.log/);
  for (const [label, text] of [["proof record", proofRecord], ["addendum record", currentSteps]]) assert.equal(asciiOnly(text), true, label + " contains non-ASCII");
});

check("addendum-scope", () => {
  const scoped = gitText(["diff", "--name-only", proofCommit, "--", packageRel, "walkthrough.md", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage"]).split("\n").filter(Boolean);
  const untracked = gitText(["ls-files", "--others", "--exclude-standard", "--", packageRel]).split("\n").filter(Boolean);
  const addendumPaths = [...new Set([...scoped, ...untracked])].sort();
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", "walkthrough.md", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/catalogue.json", "public/industry-coverage/index.html", "public/industry-coverage/requirements.csv"]; // the last four carry the open-defect wording added to the D-13 row after the proof commit
  for (const path of addendumPaths) assert.ok(allowed.includes(path), "unexpected addendum path " + path);
  for (const path of [stepsPath, packageRel + "/verify.mjs", "walkthrough.md"]) assert.ok(addendumPaths.includes(path), "addendum is missing " + path);
  assert.equal(existsSync(resolve(packageDir, "verify.mjs")), true);
});

const summary = {
  result: failures ? "FAIL" : "PASS",
  checks: checks.length,
  failures,
  source: { proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length })), browserErrors: evidence.browserErrors.length },
  register: { verifiedAtProofCommit: 29, partial: 90, notAssessed: 0, coverage: "119 / 375", completion: "29 / 375 (7.7%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
