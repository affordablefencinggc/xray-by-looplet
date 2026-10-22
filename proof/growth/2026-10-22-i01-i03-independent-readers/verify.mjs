import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { assertTraceable, rowsWithoutEvidence, unresolvedPaths } from "../../../planning/professional-coverage/evidence-paths.mjs";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-10-22-i01-i03-independent-readers";
const codeCommit = "5efd0b7daf9fd2832ee19fb51b483282274396e2";
const proofCommit = "17bd53c7ddb9d33c3b36702d3e80d3ec951e8576";
const stepsPath = packageRel + "/steps/I-01.md";
const evidencePath = packageRel + "/browser/i-exchange.json";
const visits = ["01-cad-exchange-buttons", "02-after-export"];
const runNames = ["desktop-1280x800", "tablet-834x1112"];
const captures = runNames.flatMap((run) => visits.map((visit) => `${packageRel}/runs/${run}/${visit}.png`));
const downloads = runNames.flatMap((run) => ["architect-design.dxf", "architect-design.ifc"].map((name) => `${packageRel}/runs/${run}/${name}`));
const expectedProofFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md", "public/industry-coverage/index.html", "public/industry-coverage/catalogue.json", "public/industry-coverage/requirements.csv", "walkthrough.md",
  packageRel + "/browser/i-exchange.json", packageRel + "/browser/i-exchange.log", packageRel + "/browser/i-exchange.mjs",
  packageRel + "/verify/read-ifc.mjs", packageRel + "/verify/read_dxf.py",
  stepsPath, packageRel + "/tests/coverage-tests.log", ...captures, ...downloads,
].sort();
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
const asciiOnly = (text) => [...text].every((character) => character.codePointAt(0) <= 126);
const isAncestor = (older, newer) => { try { run("git", ["merge-base", "--is-ancestor", older, newer]); return true; } catch { return false; } };

const evidence = JSON.parse(showText(proofCommit, evidencePath));
const proofRecord = showText(proofCommit, stepsPath);
const checklist = showText(proofCommit, "PROFESSIONAL-A-Z-CHECKLIST.md");
const catalogue = JSON.parse(showText(proofCommit, "public/industry-coverage/catalogue.json"));
const h1Walkthrough = showText(proofCommit, "walkthrough.md");
const currentSteps = rootText(stepsPath);
const currentWalkthrough = rootText("walkthrough.md");
const registerRows = new Map(catalogue.categories.flatMap((category) => category.items).map((item) => [item.id, item]));

check("code-commit-scope", () => {
  assert.equal(subject(codeCommit), "fix(i01): write AcDbEntity and subclass markers on every DXF entity and keep the CAD exchange buttons clear of the assistant bar");
  const outside = names(codeCommit).filter((path) => !path.startsWith(packageRel + "/"));
  assert.deepEqual(outside, ["scripts/src-test-files.json", "src/studio/architect/architect.css", "src/studio/architect/dxfConformance.test.ts", "src/studio/architect/exchange.ts"]);
  assert.ok(isAncestor(codeCommit, proofCommit));
  assert.match(showText(codeCommit, "src/studio/architect/exchange.ts"), /"AcDbPolyline"/);
  assert.doesNotMatch(showText(codeCommit + "^", "src/studio/architect/exchange.ts"), /AcDbPolyline/, "the parent wrote no subclass markers");
  assert.match(showText(codeCommit, "src/studio/architect/architect.css"), /\.arch-exchange \{ padding-bottom: 64px; \}/);
  assert.match(showText(codeCommit, "scripts/src-test-files.json"), /"src\/studio\/architect\/dxfConformance\.test\.ts"/);
});

check("live-conformance-test", () => {
  const output = run(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", "src/studio/architect/dxfConformance.test.ts", "src/studio/architect/architect.test.ts"], { stdio: ["ignore", "pipe", "pipe"] });
  assert.match(output, /^# fail 0$/m);
  assert.match(output, /every exported DXF entity carries AcDbEntity and its own subclass/);
});

check("h0-logs", () => {
  const read = (name) => showText(codeCommit, packageRel + "/h0/" + name);
  assert.match(read("mutation.log"), /✖ I-01: every exported DXF entity carries AcDbEntity and its own subclass/);
  assert.match(read("mutation.log"), /ℹ fail 1/);
  assert.match(read("architect-tests.log"), /ℹ pass 27/);
  assert.match(read("typecheck.log"), /^EXIT=0$/m);
  assert.match(read("src-tests.log"), /^EXIT=0$/m);
});

check("proof-commit-scope", () => {
  assert.equal(subject(proofCommit), "proof(i01): independent readers (ezdxf, web-ifc) read the DXF and IFC exports at both viewports; I-01 and I-03 stay partial");
  assert.deepEqual(names(proofCommit), expectedProofFiles);
  assert.ok(names(proofCommit).every((path) => !/LEDGER|master-plan|^src\//.test(path)), "the proof commit changes no source");
});

check("browser-evidence", () => {
  assert.equal(evidence.schema, "xray.i01-i03.independent-readers/v1");
  assert.deepEqual(evidence.browserErrors, []);
  assert.equal(evidence.source.srcChanges, "");
  assert.equal(evidence.source.commit, codeCommit);
  assert.deepEqual(evidence.readers, { ezdxf: "ezdxf 1.4.4", "web-ifc": "web-ifc IfcAPI2" });
  assert.deepEqual(evidence.runs.map((entry) => entry.name), runNames);
  for (const entry of evidence.runs) {
    assert.deepEqual(entry.checks.map((item) => item.id), ["dxf-read-by-ezdxf", "ifc-read-by-web-ifc", "no-error-shown"], entry.name);
    assert.ok(entry.checks.every((item) => item.pass));
    assert.equal(entry.screenshots.length, 2);
    const [dxf, ifc] = entry.checks;
    assert.equal(dxf.insunits, 4); assert.equal(dxf.auditErrors, 0); assert.equal(dxf.dxfversion, "AC1027");
    assert.deepEqual(Object.keys(dxf.entityTypes).sort(), ["ARC", "CIRCLE", "LINE", "LWPOLYLINE", "TEXT"]);
    assert.deepEqual(dxf.roomNames, ["STUDIO", "WORKSHOP"]);
    assert.equal(ifc.schema, "IFC4");
    assert.deepEqual(ifc.counts, { project: 1, site: 1, building: 1, storeys: 1, walls: 5, doors: 2, windows: 1, slabs: 1, roofs: 1 });
    assert.equal(ifc.guids, 14);
    for (const shot of entry.screenshots) {
      assert.ok(captures.includes(packageRel + "/" + shot.file), "unexpected capture " + shot.file);
      assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + shot.file)), shot.sha256, shot.file + " bytes differ from the evidence");
    }
    for (const file of entry.files) assert.equal(sha256(gitBytes(proofCommit, packageRel + "/" + file.file)), file.sha256, file.file + " bytes differ from the evidence");
  }
  assert.match(showText(proofCommit, packageRel + "/browser/i-exchange.log"), /I-01\/I-03 independent-reader acceptance passed at desktop-1280x800 and tablet-834x1112\./);
});

check("readers-rerun-on-committed-downloads", () => {
  const dir = mkdtempSync(join(tmpdir(), "xray-i-verify-"));
  for (const runName of runNames) {
    const dxfPath = join(dir, runName + ".dxf"), ifcPath = join(dir, runName + ".ifc");
    writeFileSync(dxfPath, gitBytes(proofCommit, `${packageRel}/runs/${runName}/architect-design.dxf`));
    writeFileSync(ifcPath, gitBytes(proofCommit, `${packageRel}/runs/${runName}/architect-design.ifc`));
    const dxf = JSON.parse(run("python", ["-I", resolve(packageDir, "verify", "read_dxf.py"), dxfPath]).trim().split("\n").at(-1));
    assert.equal(dxf.insunits, 4); assert.equal(dxf.auditErrors, 0);
    assert.deepEqual(dxf.layers.includes("LEVEL_Ground"), true);
    const ifc = JSON.parse(run(process.execPath, [resolve(packageDir, "verify", "read-ifc.mjs"), ifcPath]).trim().split("\n").at(-1));
    assert.equal(ifc.schema, "IFC4");
    assert.deepEqual(ifc.counts, { project: 1, site: 1, building: 1, storeys: 1, walls: 5, doors: 2, windows: 1, slabs: 1, roofs: 1 });
    assert.equal(new Set(ifc.guids).size, ifc.guids.length);
  }
});

check("coverage-log", () => {
  const coverage = showText(proofCommit, packageRel + "/tests/coverage-tests.log");
  assert.match(coverage, /^# tests 39$/m); assert.match(coverage, /^# pass 39$/m); assert.match(coverage, /^# fail 0$/m);
});

check("rows-stay-partial-with-open-items-named", () => {
  for (const id of ["I-01", "I-03"]) {
    const row = checklist.match(new RegExp("^- \\[( |x)\\] \\*\\*" + id + "\\b[^\\n]*$", "m"));
    assert.ok(row, "missing " + id);
    assert.equal(row[1], " ", id + " is not ticked");
    assert.match(row[0], /State: partial/);
    assert.match(row[0], /Independent reader added 2026-10-22/);
    assert.match(row[0], /POST-V1-BACKLOG/);
    assert.match(row[0], /proof\/growth\/2026-10-22-i01-i03-independent-readers\/steps\/I-01\.md/);
    assert.equal(registerRows.get(id).state, "partial");
    assert.equal(registerRows.get(id).checked, false);
  }
  assert.match(checklist.match(/^- \[ \] \*\*I-01\b[^\n]*$/m)[0], /Remaining: layer support is limited by the absence of CAD layers \(C-06\)/);
  assert.match(checklist.match(/^- \[ \] \*\*I-03\b[^\n]*$/m)[0], /Remaining: no desktop CAD application has opened either exported file/);
});

check("register-traceability", () => {
  assert.deepEqual(unresolvedPaths(repoRoot, registerRows), []);
  assert.deepEqual(rowsWithoutEvidence(registerRows), []);
  const tracked = new Set(gitText(["ls-files"]).split("\n").filter(Boolean));
  assert.equal(assertTraceable(repoRoot, registerRows, { isTracked: (path) => tracked.has(path) }).rows, 375);
});

check("proof-record-and-walkthrough", () => {
  assert.match(proofRecord, /^# I-01 and I-03 - exported files read by independent implementations$/m);
  assert.match(proofRecord, /Where to see it \(click path\)/);
  assert.match(proofRecord, /`5efd0b7d`/);
  assert.match(proofRecord, /Jev review pending/);
  assert.match(h1Walkthrough, /I-01 and I-03 exports read by independent implementations \(rows stay partial\)/);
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
  source: { codeCommit, proofCommit, proofSubject: subject(proofCommit), browserRunCommit: evidence.source.commit },
  browser: { runs: evidence.runs.map((entry) => ({ name: entry.name, checks: entry.checks.length, screenshots: entry.screenshots.length, files: entry.files.length })), browserErrors: evidence.browserErrors.length },
  register: { "I-01": "partial, unticked", "I-03": "partial, unticked" },
  checksList: checks,
}, null, 2));
process.exitCode = failures ? 1 : 0;
