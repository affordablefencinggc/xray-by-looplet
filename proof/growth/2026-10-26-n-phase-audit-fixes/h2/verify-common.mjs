import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const [rowId, baseline, h0, h1] = process.argv.slice(2);
if (!rowId || !baseline || !h0 || !h1) throw new Error("usage: wrapper supplies rowId, baseline, H0 and H1 pins");
const proof = "proof/growth/2026-10-26-n-phase-audit-fixes";
const runtimeFiles = [
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/LoadScheduleImportBox.tsx",
  "src/studio/industries/electrical/circuitBoardJoin.ts",
  "src/studio/industries/electrical/csvTable.ts",
  "src/studio/industries/industryDrafts.css",
];
const checks = [];

function git(args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    timeout: 30000,
  });
}

function blob(commit, path) {
  return execFileSync("git", ["show", commit + ":" + path], {
    cwd: root,
    maxBuffer: 32 * 1024 * 1024,
    timeout: 30000,
  });
}

function textAt(commit, path) {
  return blob(commit, path).toString("utf8");
}

function jsonAt(commit, path) {
  return JSON.parse(textAt(commit, path));
}

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function check(name, fn) {
  try {
    checks.push({ name, pass: true, detail: fn() });
  } catch (error) {
    checks.push({ name, pass: false, detail: error.message });
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function csvRecords(source) {
  const records = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      records.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    records.push(row);
  }
  return records;
}

function runEvidence(result, mode, expectedScreenshots, checkIds) {
  need(result.mode === mode, "mode mismatch: " + result.mode);
  need(result.runs.length === 2, "expected desktop and tablet runs");
  need(result.browserErrors.length === 0, "browser errors: " + JSON.stringify(result.browserErrors));
  const expected = [
    { name: "desktop-1280x800", width: 1280, height: 800 },
    { name: "tablet-834x1112", width: 834, height: 1112 },
  ];
  for (let i = 0; i < expected.length; i += 1) {
    const target = expected[i];
    const run = result.runs[i];
    need(run.name === target.name, "run " + i + " name mismatch: " + run.name);
    need(run.viewport.width === target.width && run.viewport.height === target.height, run.name + " viewport mismatch");
    need(run.screenshots.length === expectedScreenshots, run.name + " screenshot count mismatch");
    need(run.checks.every((item) => item.pass === true), run.name + " includes a failed check");
    for (const id of checkIds) need(run.checks.some((item) => item.id === id && item.pass === true), run.name + " missing check " + id);
    const overflow = run.checks.find((item) => item.id === "no-page-width-horizontal-overflow");
    need(overflow && overflow.documentWidth <= overflow.viewportWidth, run.name + " page overflow was not ruled out");
  }
  need(result.screenshots.length === expectedScreenshots * 2, "flat screenshot list mismatch");
  for (const run of result.runs) {
    const flat = result.screenshots.filter((shot) => shot.file.includes(run.name));
    need(flat.length === run.screenshots.length, run.name + " flat and nested screenshot lists differ");
  }
}

function verifyPngs(result, expectedPrefix) {
  for (const shot of result.screenshots) {
    need(shot.file.startsWith(expectedPrefix), "unexpected screenshot prefix: " + shot.file);
    need(!shot.file.includes("..") && !shot.file.startsWith("/"), "unsafe screenshot path: " + shot.file);
    const bytes = blob(h1, proof + "/h1/" + shot.file);
    need(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), shot.file + " is not PNG");
    need(bytes.readUInt32BE(16) === shot.width, shot.file + " width differs from evidence JSON");
    need(bytes.readUInt32BE(20) === shot.height, shot.file + " height differs from evidence JSON");
    need(bytes.length === shot.bytes, shot.file + " byte length differs from evidence JSON");
    need(sha256(bytes) === shot.sha256, shot.file + " SHA-256 differs from evidence JSON");
    const run = result.runs.find((item) => shot.file.includes(item.name));
    need(run && shot.width === run.viewport.width && shot.height === run.viewport.height, shot.file + " viewport mismatch");
  }
}

check("pinned baseline, H0 and H1 commits exist in ancestry", () => {
  for (const commit of [baseline, h0, h1]) git(["cat-file", "-e", commit + "^{commit}"]);
  git(["merge-base", "--is-ancestor", baseline, h0]);
  git(["merge-base", "--is-ancestor", h0, h1]);
  const head = git(["rev-parse", "HEAD"]).trim();
  git(["merge-base", "--is-ancestor", h1, head]);
  return "baseline " + baseline + " -> H0 " + h0 + " -> H1 " + h1;
});

check("H0 contains the reviewed electrical runtime and regression changes", () => {
  const files = git(["diff-tree", "--no-commit-id", "--name-only", "-r", h0 + "^", h0]).trim().split(/\r?\n/);
  for (const path of runtimeFiles) need(files.includes(path), "H0 is missing runtime file " + path);
  for (const path of [
    "src/studio/industries/electrical/circuitBoardJoin.test.ts",
    "src/studio/industries/electrical/loadScheduleImport.test.ts",
  ]) need(files.includes(path), "H0 is missing regression test " + path);
  const join = textAt(h0, "src/studio/industries/electrical/circuitBoardJoin.ts");
  const result = textAt(h0, "src/studio/industries/electrical/ElectricalDraftResult.tsx");
  const csv = textAt(h0, "src/studio/industries/electrical/csvTable.ts");
  need(join.includes("phaseUnknowns"), "H0 join omits phaseUnknowns");
  need(result.includes("data-electrical-phase-unknown"), "H0 result omits the phase-unknown detail");
  need(csv.includes("export function nextPastedCsvName"), "H0 omits distinct pasted CSV naming");
  return files.length + " H0 paths; unknown-phase, card and source-name implementation is present";
});

check("H0 red-first and green source-test logs are committed", () => {
  const red = textAt(h0, proof + "/h0/N-07-N-02-red-before.log");
  const green = textAt(h0, proof + "/h0/N-07-N-02-green.log");
  need(red.includes("SyntaxError") && red.includes("nextPastedCsvName"), "red-first log does not capture the missing export failure");
  need(green.includes("ℹ fail 0"), "green H0 log does not end in a zero-failure test batch");
  const typecheck = blob(h0, proof + "/h0/typecheck.log");
  need(typecheck.length === 0, "typecheck log was expected to be empty on success");
  return "expected-red log, green source suite log and successful typecheck log are pinned in H0";
});

check("H1 contains no unreviewed source changes after H0", () => {
  const changed = git(["diff", "--name-only", h0, h1]).trim().split(/\r?\n/).filter(Boolean);
  need(!changed.some((path) => path.startsWith("src/studio/industries/electrical/") || path === "src/studio/industries/industryDrafts.css"), "H1 changes electrical source code");
  for (const path of runtimeFiles) need(sha256(blob(h0, path)) === sha256(blob(h1, path)), "H0 source differs in H1: " + path);
  return "H1 records proof/register only; all H0 runtime blobs are unchanged";
});

check("baseline source manifest matches baseline and H0 Git blobs", () => {
  const manifest = jsonAt(h1, proof + "/h1/browser/baseline-source-manifest.json");
  need(manifest.runtimeSourceCommit === "755321c4", "manifest does not name the baseline");
  need(manifest.branchHead === h0, "manifest branch head differs from H0");
  need(manifest.restoredH0 === true, "manifest does not confirm H0 restoration");
  for (const item of manifest.files) {
    need(runtimeFiles.includes(item.path), "manifest contains an unexpected runtime file " + item.path);
    need(git(["rev-parse", baseline + ":" + item.path]).trim() === item.baselineBlob, "baseline blob mismatch: " + item.path);
    need(git(["rev-parse", h0 + ":" + item.path]).trim() === item.h0Blob, "H0 blob mismatch: " + item.path);
  }
  need(manifest.files.length === runtimeFiles.length, "manifest runtime file count mismatch");
  return manifest.files.length + " baseline and H0 blobs match the recorded restore guard";
});

const greenIds = [
  "synthetic-board-imported",
  "first-pasted-batch-imported",
  "two-pasted-batches-have-distinct-sources",
  "phase-card-values-and-no-horizontal-scroll",
  "board-way-equipment-sources-and-no-horizontal-scroll",
  "phase-unknown-is-explicit-and-named",
  "no-page-width-horizontal-overflow",
  "distinct-sources-and-unknown-phase-survive-reload",
];
const redIds = [
  "synthetic-board-imported",
  "first-pasted-batch-imported",
  "second-pasted-batch-refused-on-baseline",
  "baseline-phase-table-columns-overflow",
  "baseline-join-omits-unknown-phase-disclosure",
  "no-page-width-horizontal-overflow",
];

check("expected-red browser proof reproduces all three baseline defects", () => {
  const red = jsonAt(h1, proof + "/h1/browser/expected-red.json");
  need(red.result === "EXPECTED RED: baseline exhibits three independently observed follow-up defects", "expected-red result text mismatch");
  need(red.source.runtimeSourceCommit === baseline, "expected-red runtime source is not the baseline commit");
  need(red.source.checkoutCommit === h0, "expected-red branch HEAD is not H0");
  runEvidence(red, "expected-red", 3, redIds);
  for (const run of red.runs) {
    const refusal = run.checks.find((item) => item.id === "second-pasted-batch-refused-on-baseline");
    need(refusal.status === "refused", run.name + " does not prove second-paste refusal");
    const table = run.checks.find((item) => item.id === "baseline-phase-table-columns-overflow");
    need(table.scrollWidth > table.clientWidth, run.name + " does not prove table overflow");
    const unknown = run.checks.find((item) => item.id === "baseline-join-omits-unknown-phase-disclosure");
    need(unknown.phaseUnknownCount === 0, run.name + " baseline unexpected phase-unknown detail");
  }
  verifyPngs(red, "runs-red/");
  return "desktop/tablet expected-red: 6 checks and 6 inspected captures; 0 console/page/HTTP errors";
});

check("H0 green browser proof passes all electrical follow-up checks", () => {
  const green = jsonAt(h1, proof + "/h1/browser/green.json");
  need(green.result === "PASS", "green result mismatch");
  need(green.source.runtimeSourceCommit === h0 && green.source.checkoutCommit === h0, "green source does not pin H0");
  runEvidence(green, "green", 4, greenIds);
  for (const run of green.runs) {
    const imports = run.checks.find((item) => item.id === "two-pasted-batches-have-distinct-sources");
    need(imports.first === "Imported from pasted CSV 1, line 2" && imports.second === "Imported from pasted CSV 2, line 2", run.name + " distinct paste sources are missing");
    const phase = run.checks.find((item) => item.id === "phase-card-values-and-no-horizontal-scroll");
    need(phase.text.includes("Demand Unknown") && phase.text.includes("Largest imbalance 72.7%") && phase.text.includes("Within threshold No"), run.name + " phase card lacks demand, balance or judgement");
    need(phase.metrics.scrollWidth <= phase.metrics.clientWidth + 1, run.name + " phase cards horizontally overflow");
    const schedule = run.checks.find((item) => item.id === "board-way-equipment-sources-and-no-horizontal-scroll");
    need(schedule.equipmentText.includes("SYNTHETIC TEST TABLE - not a standard"), run.name + " source label is missing");
    need(schedule.equipmentText.includes("Imported from pasted CSV 1, line 2"), run.name + " row source is missing");
    const unknown = run.checks.find((item) => item.id === "phase-unknown-is-explicit-and-named");
    need(unknown.headline.includes("phase agreement could not be checked"), run.name + " does not disclose uncheckable phase state");
    need(unknown.details.includes("C3 at board DB-1 way 3") && unknown.details.includes("3-phase") && unknown.details.includes("not stated"), run.name + " phase-unknown detail is incomplete");
  }
  need(green.networkDiagnostics.every((item) => item.includes("ERR_ABORTED") && item.includes("/api/pricing-research")), "unexpected network diagnostic: " + JSON.stringify(green.networkDiagnostics));
  verifyPngs(green, "runs-green/");
  return "desktop/tablet green: 8 checks each, 8 inspected captures and persisted sources; 0 browser errors";
});

check("row-specific step and register keep requirement honest and traceable", () => {
  const step = textAt(h1, proof + "/steps/" + rowId + ".md");
  const requirement = rowId === "N-02" ? "Diversity and connected demand reconcile checked inputs." : "Ways, phases and equipment reconcile connected circuits.";
  need(step.includes(requirement), rowId + " step omits its requirement");
  need(step.includes(h0) && step.includes(baseline), rowId + " step omits exact source commits");
  need(step.includes("## Captures") && step.includes("## Executed checks") && step.includes("## Remaining limits"), rowId + " step sections are incomplete");
  need(step.includes("remains partial and unticked") || step.includes(rowId + " remains partial and unticked"), rowId + " remaining state is unclear");

  const register = textAt(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const row = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **" + rowId + " "));
  need(row, rowId + " missing or checked in register");
  need(row.includes("State: partial") && row.includes(proof + "/steps/" + rowId + ".md"), rowId + " partial state or step link missing");

  const csv = csvRecords(textAt(h1, "public/industry-coverage/requirements.csv"));
  const csvRow = csv.find((item) => item[0] === rowId);
  need(csvRow && csvRow[4] === "partial" && csvRow[8] === "no", rowId + " generated state is not partial and unticked");
  need(csvRow[6].includes(proof + "/steps/" + rowId + ".md"), rowId + " generated proof path missing");
  for (const path of csvRow[5].split("; ").filter(Boolean)) git(["cat-file", "-e", h1 + ":" + path]);
  for (const path of csvRow[6].split("; ").filter(Boolean)) git(["cat-file", "-e", h1 + ":" + path]);
  const coverage = jsonAt(h1, "planning/professional-coverage/validation.json");
  need(coverage.requirements === 375 && coverage.verifiedRequirements === 55, "generated coverage count changed unexpectedly");
  return rowId + " partial and unticked; all code and proof paths resolve in H1; 55/375 coverage remains unchanged";
});

check("H1 file inventory and row-specific screenshots stay below the checkpoint ceiling", () => {
  const changed = git(["diff", "--name-only", h0, h1]).trim().split(/\r?\n/).filter(Boolean);
  need(changed.length < 100, "H1 commit exceeded the 100-file checkpoint target");
  return changed.length + " H1 paths; rows are partial-to-partial and remain unticked";
});

const failures = checks.filter((item) => !item.pass);
console.log("ROW " + rowId + " H2 pins");
console.log("BASELINE " + baseline);
console.log("H0 " + h0);
console.log("H1 " + h1);
for (const item of checks) console.log((item.pass ? "PASS " : "FAIL ") + item.name + " - " + item.detail);
console.log((failures.length === 0 ? "PASS " : "FAIL ") + (checks.length - failures.length) + "/" + checks.length + " checks, " + failures.length + " failures");
if (failures.length > 0) process.exitCode = 1;
