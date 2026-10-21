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
const packageRel = "proof/growth/2026-10-22-d08-viewport-scales";
const proofCommit = "85fa6b60d96995e14b27819d41ece80a91e945bb";
const stepsPath = packageRel + "/steps/D-08.md";
const evidencePath = packageRel + "/browser/d08-viewport-scales.json";
const registerPaths = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/validation.json",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const visits = ["01-three-viewports", "02-viewport-1-changed", "03-after-reload"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const expectedProofFiles = [
  ...registerPaths,
  packageRel + "/browser/d08-viewport-scales.json",
  packageRel + "/browser/d08-viewport-scales.log",
  packageRel + "/browser/d08-viewport-scales.mjs",
  ...runNames.flatMap((run) => ["sheet-three-scales.pdf", "sheet-after-change.pdf", "sheet-after-reload.pdf"].map((name) => `${packageRel}/runs/${run}/${name}`)),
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
  assert.equal(subject(proofCommit), "proof(d08): tick viewports and per-view scale with desktop and tablet browser evidence");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.d08.viewport-scales/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.ok(isAncestor(evidence.source.commit, proofCommit), "the harness ran before the proof commit");
  assert.deepEqual(evidence.model, { widthMm: 9000, depthMm: 6000, note: "the built-in demonstration building outer walls" });
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  const expected = { "pdf-measures-each-scale": [50, 100, 200], "changing-one-scale-moves-only-that-viewport": [100, 100, 200], reload: [100, 100, 200] };
  const pdfFor = { "pdf-measures-each-scale": "sheet-three-scales.pdf" };
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["scales-set", "pdf-measures-each-scale", "changing-one-scale-moves-only-that-viewport", "reload"], entry.name);
    assert.equal(entry.screenshots.length, 3, entry.name);
    assert.deepEqual(entry.checks.find((item) => item.id === "scales-set").layout.viewports.map((v) => v.scale), ["50", "100", "200"]);
    assert.deepEqual(entry.checks.find((item) => item.id === "scales-set").onScreenLabels.map((t) => t.split(" / ").at(-1)), ["1:50", "1:100", "1:200"]);
    for (const [id, scales] of Object.entries(expected)) {
      const analysis = entry.checks.find((item) => item.id === id).analysis;
      analysis.forEach((viewport, i) => {
        for (const scale of [50, 100, 200]) {
          const { horizontal, vertical } = viewport.found[scale];
          if (scale === scales[i]) assert.ok(horizontal >= 3 && vertical >= 2, `${entry.name} ${id} viewport ${i + 1} draws the 1:${scale} lines`);
          else assert.equal(horizontal + vertical, 0, `${entry.name} ${id} viewport ${i + 1} draws no 1:${scale} lines`);
        }
      });
    }
    const bytes = gitBytes(proofCommit, `${packageRel}/runs/${entry.name}/sheet-three-scales.pdf`);
    assert.equal(sha256(bytes), entry.checks.find((item) => item.id === "pdf-measures-each-scale").pdfSha256);
    for (const name of ["sheet-after-change.pdf", "sheet-after-reload.pdf"]) assert.equal(gitBytes(proofCommit, `${packageRel}/runs/${entry.name}/${name}`).subarray(0, 5).toString("latin1"), "%PDF-");
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
  }
});

check("live-pdf-measurement", () => {
  // Re-measure the committed PDF in a child process so the claim does not rest on the recorded numbers alone.
  const script = `
    import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
    import { join } from "node:path";
    import { tmpdir } from "node:os";
    import { pathToFileURL } from "node:url";
    const pdfjs = await import(pathToFileURL(process.argv[2]).href);
    const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(process.argv[3])), useSystemFonts: true }).promise;
    const page = await doc.getPage(1), ol = await page.getOperatorList(), O = pdfjs.OPS;
    const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
    let ctm = [1,0,0,1,0,0]; const st = [], widths = [];
    ol.fnArray.forEach((f, i) => { const a = ol.argsArray[i]; if (f === O.save) st.push(ctm); else if (f === O.restore) ctm = st.pop() ?? ctm; else if (f === O.transform) ctm = mul(ctm, a); else if (f === O.constructPath) { const [x0,y0,x1,y1] = a[2]; const p=(x,y)=>[ctm[0]*x+ctm[2]*y+ctm[4], ctm[1]*x+ctm[3]*y+ctm[5]]; const A=p(x0,y0), B=p(x1,y1); if (Math.abs(B[1]-A[1]) < 0.5) widths.push(Math.abs(B[0]-A[0])); } });
    console.log(JSON.stringify(widths));`;
  const dir = mkdtempSync(join(tmpdir(), "d08-verify-"));
  const file = join(dir, "measure.mjs");
  writeFileSync(file, script);
  const pdfPath = join(dir, "sheet.pdf");
  writeFileSync(pdfPath, gitBytes(proofCommit, `${packageRel}/runs/desktop-1280x800/sheet-three-scales.pdf`));
  const widths = JSON.parse(run(process.execPath, [file, resolve(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs"), pdfPath]).trim());
  const MM = 72 / 25.4;
  for (const scale of [50, 100, 200]) {
    const want = 9000 / scale * MM;
    assert.ok(widths.some((w) => Math.abs(w - want) < want * 0.005), `a horizontal line of ${want.toFixed(2)} pt (9000 mm at 1:${scale}) is drawn`);
  }
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 34$/m);
  assert.match(coverage, /^# pass 34$/m);
  assert.match(coverage, /^# fail 0$/m);
  assert.match(showText(proofCommit, packageRel + "/browser/d08-viewport-scales.log"), /D-08 acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("h1-checklist-row", () => {
  const row = checklist.match(/^- \[( |x)\] \*\*D-08\b[^\n]*$/m);
  assert.ok(row, "missing D-08 row");
  assert.equal(row[1], "x");
  assert.match(row[0], /State: verified/);
  assert.match(row[0], /Jev review pending/);
  assert.match(row[0], /proof\/growth\/2026-10-22-d08-viewport-scales\/steps\/D-08\.md/);
  assert.equal(row[0].includes("not-assessed"), false);
});

check("register-counts-at-proof-commit", () => {
  assert.equal(checklistRows.length, 375);
  const count = (state) => checklistRows.filter((row) => row.state === state).length;
  assert.equal(count("verified"), 27);
  assert.equal(count("partial"), 90);
  assert.equal(count("not-assessed"), 4);
  assert.equal(checklistRows.filter((row) => row.checked).length, 27);
  assert.match(checklist, /117 \/ 375 state coverage = 27 verified \+ 90 partial\*\*; planned 1, gaps 233, in-progress 0, dependency-blocked 19, failed 1, not-assessed 4\./);
  assert.equal(validation.verifiedRequirements, 27);
  assert.match(crosswalk, /assert\.equal\(verified\.length, 27\)/);
  assert.match(crosswalk, /"D-01", "D-02", "D-03", "D-04", "D-05", "D-06", "D-07", "D-08"/);
  assert.equal(catalogueItems.length, 375);
  assert.equal(catalogueItems.filter((item) => item.state === "verified").length, 27);
  assert.equal(catalogueItems.filter((item) => item.state === "not-assessed").length, 4);
  const d08 = registerRows.get("D-08");
  assert.equal(d08.state, "verified");
  assert.equal(d08.checked, true);
  assert.ok(d08.evidence.includes(stepsPath));
  assert.match(report, /<strong>27<\/strong><span>Acceptance rows checked<\/span>/);
  assert.match(report, /4<\/strong><span>Not assessed<\/span>/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# D-08 - viewports and per-view scale$/m);
    assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /D-08 viewports and per-view scale proven, 26 to 27 verified/);
  assert.match(h1Walkthrough, /27 \/ 375 \(7\.2%\)/);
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
  const allowed = [stepsPath, packageRel + "/verification.log", packageRel + "/verify.mjs", "walkthrough.md", "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/catalogue.json", "public/industry-coverage/index.html", "public/industry-coverage/requirements.csv"]; // the last four carry the open-defect wording added to the D-08 row after the proof commit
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
  register: { verifiedAtProofCommit: 27, partial: 90, notAssessed: 4, coverage: "117 / 375", completion: "27 / 375 (7.2%)" },
  checksList: checks,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures ? 1 : 0;
