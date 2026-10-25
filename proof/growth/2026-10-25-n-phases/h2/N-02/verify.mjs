import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const baseline = "ceefa8ad2e2aac772324a3aab9861e3401f82d6d";
const h0 = "45cd967cd573924199ed0781eef9bcb6e42acf29";
const h1 = "e8f4d980519a401f9ad0877e0415733de144da42";
const proof = "proof/growth/2026-10-25-n-phases";
const checks = [];

function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
}

function blob(commit, path) {
  return execFileSync("git", ["show", commit + ":" + path], {
    cwd: root,
    maxBuffer: 32 * 1024 * 1024,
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

function inspectPng(bytes, screenshot, label) {
  need(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), label + ": PNG signature mismatch");
  need(bytes.readUInt32BE(16) === screenshot.width, label + ": PNG width mismatch");
  need(bytes.readUInt32BE(20) === screenshot.height, label + ": PNG height mismatch");
  need(bytes.length === screenshot.bytes, label + ": byte count mismatch");
  need(sha256(bytes) === screenshot.sha256, label + ": SHA-256 mismatch");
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

function verifyRunSet(result, expected, checkIds) {
  need(result.runs.length === expected.length, "expected " + expected.length + " runs, got " + result.runs.length);
  for (let i = 0; i < expected.length; i += 1) {
    const target = expected[i];
    const run = result.runs[i];
    need(run.name === target.name, "run " + (i + 1) + ": expected " + target.name + ", got " + run.name);
    need(run.viewport.width === target.width && run.viewport.height === target.height, run.name + ": viewport mismatch");
    need(run.checks.length === target.checkCount, run.name + ": expected " + target.checkCount + " checks, got " + run.checks.length);
    need(run.checks.every((item) => item.pass === true), run.name + ": one or more checks failed");
    for (const id of checkIds) need(run.checks.some((item) => item.id === id && item.pass === true), run.name + ": missing passing check " + id);
    const overflow = run.checks.find((item) => item.id === "no-page-width-horizontal-overflow");
    need(overflow?.overflow === false, run.name + ": page width overflows");
    need(run.screenshots.length === target.screenshots, run.name + ": capture count mismatch");
  }
  need(Array.isArray(result.browserErrors) && result.browserErrors.length === 0, "browser errors: " + JSON.stringify(result.browserErrors));
}

function verifyCaptures(result, directory, total) {
  need(result.screenshots.length === total, "expected " + total + " captures, got " + result.screenshots.length);
  const unique = new Set();
  for (const shot of result.screenshots) {
    need(!shot.file.includes("..") && !shot.file.startsWith("/"), "unsafe screenshot path " + shot.file);
    need(!unique.has(shot.file), "duplicate screenshot " + shot.file);
    unique.add(shot.file);
    const bytes = blob(h1, proof + "/" + directory + "/" + shot.file);
    inspectPng(bytes, shot, shot.file);
    const run = result.runs.find((candidate) => shot.file.includes(candidate.name));
    need(run, "capture is not associated with a viewport run: " + shot.file);
    need(shot.width === run.viewport.width && shot.height === run.viewport.height, shot.file + ": recorded dimensions do not match viewport");
  }
  for (const run of result.runs) {
    const runShots = result.screenshots.filter((shot) => shot.file.includes(run.name));
    need(runShots.length === run.screenshots.length, run.name + ": flat and per-run capture lists differ");
  }
  return total + " captures, PNG dimensions and SHA-256 match committed H1 blobs";
}

check("pinned baseline, H0 and H1 commits exist in ancestry order", () => {
  for (const commit of [baseline, h0, h1]) git(["cat-file", "-e", commit + "^{commit}"]);
  git(["merge-base", "--is-ancestor", baseline, h0]);
  git(["merge-base", "--is-ancestor", h0, h1]);
  return "baseline " + baseline + " -> H0 " + h0 + " -> H1 " + h1;
});

const h0Paths = git(["diff-tree", "--no-commit-id", "--name-only", "-r", h0 + "^", h0])
  .trim()
  .split(/\r?\n/)
  .filter(Boolean);
const electricalPaths = h0Paths.filter((path) => path.startsWith("src/studio/industries/electrical/") || path === "src/studio/industries/industryDrafts.css");

check("H1 preserves every H0 electrical code and test blob", () => {
  need(electricalPaths.length >= 10, "only " + electricalPaths.length + " H0 electrical paths found");
  const changedAfterH0 = git(["diff", "--name-only", h0, h1]).trim().split(/\r?\n/).filter(Boolean);
  const overlap = changedAfterH0.filter((path) => electricalPaths.includes(path));
  need(overlap.length === 0, "electrical code changed in H1: " + overlap.join(", "));
  for (const path of electricalPaths) need(blob(h0, path).equals(blob(h1, path)), "blob differs: " + path);
  return electricalPaths.length + " H0 code/test/style paths match byte-for-byte";
});

check("H0 red-first, green and typecheck records show failure then recovery", () => {
  const red = textAt(h0, proof + "/h0/N-02-red-before.log");
  const green = textAt(h0, proof + "/h0/N-02-green.log");
  const typecheck = textAt(h0, proof + "/h0/N-02-typecheck.log");
  need(/# pass 61\b/.test(red) && /# fail 4\b/.test(red), "red-first log does not show 4 expected failures");
  need(/# pass 65\b/.test(green) && /# fail 0\b/.test(green), "green log does not show 65 passing tests");
  need(/exit code:?\s+0/.test(typecheck), "H0 typecheck did not exit 0");
  return "red-first 61 pass / 4 fail; green 65 pass / 0 fail; typecheck exit 0";
});

const green = jsonAt(h1, proof + "/browser/N-02-green.json");
check("N-02 green browser journey meets desktop and tablet acceptance", () => {
  need(green.schema === "xray.electrical.n02-phase-balance/v1", "green schema mismatch");
  need(green.mode === "green" && green.result === "PASS", "green result is not PASS");
  need(green.source.commit === h0 && green.source.checkedOutBaseline === false, "green source does not pin clean H0");
  verifyRunSet(green, [
    { name: "desktop-1280x800", width: 1280, height: 800, screenshots: 3, checkCount: 8 },
    { name: "tablet-834x1112", width: 834, height: 1112, screenshots: 3, checkCount: 8 },
  ], [
    "synthetic-board-imported",
    "synthetic-phase-load-rows-imported",
    "user-supplied-threshold-and-source",
    "per-board-per-phase-connected-load-and-imbalance",
    "unbalanced-case-names-exact-way-and-phases-in-one-sentence",
    "phase-table-has-labelled-horizontal-scroll",
    "threshold-phase-totals-and-finding-survive-reload",
    "no-page-width-horizontal-overflow",
  ]);
  for (const run of green.runs) {
    const balance = run.checks.find((item) => item.id === "per-board-per-phase-connected-load-and-imbalance");
    need(balance.row.includes("DB-1") && balance.row.includes("18") && balance.row.includes("66.7% (L1 to L2)"), run.name + ": expected connected load or imbalance missing");
    const issue = run.checks.find((item) => item.id === "unbalanced-case-names-exact-way-and-phases-in-one-sentence");
    for (const value of ["Board DB-1", "66.7%", "L1", "L2", "20%", "SYNTHETIC DESIGN NOTE N-02", "DB-1 way 1", "C1"]) {
      need(issue.issue.includes(value), run.name + ": finding omits " + value);
    }
    const table = run.checks.find((item) => item.id === "phase-table-has-labelled-horizontal-scroll");
    need(table.clientWidth < table.scrollWidth && table.scrollWidth === 1120, run.name + ": phase table scroll evidence is invalid");
  }
  return "desktop and tablet: 16 passing checks, zero browser errors";
});

check("N-02 green screenshots match every committed PNG hash and viewport", () => verifyCaptures(green, "h1", 6));

const red = jsonAt(h1, proof + "/browser/N-02-red.json");
check("N-02 expected-red run reproduces missing phase balance on review baseline", () => {
  need(red.schema === green.schema, "red schema mismatch");
  need(red.mode === "expect-red" && red.result === "EXPECTED RED: baseline has no phase load totals or sourced imbalance threshold", "red result mismatch");
  need(red.source.commit === baseline && red.source.checkedOutBaseline === true, "red source does not pin the N-07 H2 baseline");
  verifyRunSet(red, [
    { name: "desktop-1280x800", width: 1280, height: 800, screenshots: 1, checkCount: 4 },
    { name: "tablet-834x1112", width: 834, height: 1112, screenshots: 1, checkCount: 4 },
  ], ["synthetic-board-imported", "synthetic-phase-load-rows-imported", "baseline-lacks-phase-load-balance", "no-page-width-horizontal-overflow"]);
  return "desktop and tablet: 8 expected-red checks, zero browser errors";
});

check("N-02 expected-red screenshots match committed PNG hashes and viewport", () => verifyCaptures(red, "h1", 2));

const regression = jsonAt(h1, proof + "/browser/N-07-regression-green.json");
check("current-code N-07 regression journey passes at desktop and tablet", () => {
  need(regression.schema === "xray.electrical.n07-phase-equipment/v1", "N-07 schema mismatch");
  need(regression.mode === "green" && regression.result === "PASS", "N-07 regression result is not PASS");
  need(regression.source.commit === h0 && regression.source.changes === "", "N-07 regression source does not pin H0");
  verifyRunSet(regression, [
    { name: "desktop-1280x800", width: 1280, height: 800, screenshots: 6, checkCount: 7 },
    { name: "tablet-834x1112", width: 834, height: 1112, screenshots: 6, checkCount: 7 },
  ], [
    "synthetic-board-imported",
    "circuit-way-phases-and-file-line-source-imported",
    "board-way-counts-and-spare-numbers-rendered",
    "way-equipment-and-sourced-rating-rendered",
    "phase-mismatch-names-board-way-and-both-phases",
    "phases-equipment-and-sources-survive-reload",
    "no-page-width-horizontal-overflow",
  ]);
  return "desktop and tablet: 14 passing checks, zero browser errors";
});

check("N-07 regression screenshots match every committed PNG hash and viewport", () => verifyCaptures(regression, "h1", 12));

check("executed H1 test, planning and typecheck logs are clean", () => {
  const srcTests = textAt(h1, proof + "/h1/N-02-src-tests.log");
  const planningTests = textAt(h1, proof + "/h1/N-02-planning-tests.log");
  const typecheck = textAt(h1, proof + "/h1/N-02-typecheck-postsentence.log");
  need(/pass 142\b/.test(srcTests) && /fail 0\b/.test(srcTests), "source test log is not 142 pass / 0 fail");
  need(/pass 34\b/.test(planningTests) && /fail 0\b/.test(planningTests), "planning test log is not 34 pass / 0 fail");
  need(/exit code:?\s+0/.test(typecheck), "H1 typecheck did not exit 0");
  return "source 142 pass / 0 fail; planning 34 pass / 0 fail; typecheck exit 0";
});

check("all four owned browser servers have recorded clean stop confirmations", () => {
  const files = [
    "green-n02-dev-server.json",
    "green-n02-final-dev-server.json",
    "red-n02-dev-server.json",
    "n07-regression-dev-server.json",
  ];
  for (const file of files) {
    const record = jsonAt(h1, proof + "/h1/" + file);
    need(Number.isInteger(record.pid) && record.pid > 0, file + ": missing PID");
    need(typeof record.createdAt === "string" && record.createdAt.length > 0, file + ": missing creation time");
    need(record.port === 8101 && record.command.includes("--port 8101"), file + ": server identity mismatch");
    need((record.stoppedAt || record.stopConfirmedAt) && record.stopNote.includes("listener confirmed closed"), file + ": stop was not confirmed");
  }
  return "4 owned servers stopped after PID, creation time and command checks";
});

check("H1 step record states requirement, exact baseline and limits", () => {
  const step = textAt(h1, proof + "/steps/N-02.md");
  for (const value of [
    "Acceptance: \"Diversity and connected demand reconcile checked inputs.\"",
    h0,
    baseline,
    "N-02-green.json",
    "N-02-red.json",
    "N-07-regression-green.json",
    "## State and limits",
    "No qualified electrical review",
    "Jev review is pending",
  ]) need(step.includes(value), "N-02 step is missing " + JSON.stringify(value));
  return proof + "/steps/N-02.md";
});

check("H1 register and generated catalogue keep N-02 and N-07 partial and unticked", () => {
  const register = textAt(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  for (const id of ["N-02", "N-07"]) {
    const row = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **" + id + " "));
    need(row, id + " is missing or checked in the register");
    need(row.includes("State: partial"), id + " register state is not partial");
    need(row.includes(proof + "/steps/"), id + " register does not cite its proof");
  }
  const records = csvRecords(textAt(h1, "public/industry-coverage/requirements.csv"));
  const csvRow = records.find((record) => record[0] === "N-02");
  need(csvRow && csvRow[4] === "partial", "generated requirements catalogue does not mark N-02 partial");
  need(csvRow[6]?.includes(proof + "/steps/N-02.md"), "generated catalogue does not cite N-02 proof");
  const rows = records.filter((record) => /^[A-Z]{1,2}-\d{2}$/.test(record[0] || ""));
  const validation = jsonAt(h1, "planning/professional-coverage/validation.json");
  const verified = rows.filter((record) => record[4] === "verified").length;
  need(rows.length === 375 && validation.requirements === 375, "expected 375 requirements, got " + rows.length);
  need(verified === 55 && verified === validation.verifiedRequirements, "generated verified count is inconsistent");
  return "N-02 and N-07 partial/unticked; generated count " + verified + " of " + rows.length;
});

check("walkthrough records N-02 proof, test results and remaining boundary", () => {
  const walkthrough = textAt(h1, "walkthrough.md");
  const entry = walkthrough.split(/(?=^## )/m).find((section) => section.startsWith("## 2026-10-25 - N-02 Electrical load schedules: partial to partial"));
  need(entry, "N-02 walkthrough entry missing");
  for (const value of [h0, "N-02 remains unticked and partial", "65 tests", "node scripts/run-src-tests.mjs passed", "required professional-coverage and coordination suites passed", "zero browser errors", proof + "/steps/N-02.md"]) {
    need(entry.includes(value), "N-02 walkthrough entry is missing " + JSON.stringify(value));
  }
  need(entry.toLowerCase().includes("synthetic") && entry.toLowerCase().includes("qualified designer review"), "walkthrough omits its evidence limits");
  return "partial-to-partial entry, proof path, tests and synthetic-data limit";
});

const failures = checks.filter((item) => !item.pass);
for (const item of checks) {
  console.log((item.pass ? "PASS " : "FAIL ") + item.name + " - " + item.detail);
}
console.log("");
console.log((failures.length === 0 ? "PASS" : "FAIL") + " " + (checks.length - failures.length) + "/" + checks.length + " checks, " + failures.length + " failures");
if (failures.length) process.exitCode = 1;
