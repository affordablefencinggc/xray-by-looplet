import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../");
const h0 = "e70bbc0d143e913288b11ce5005f8f120f065fdf";
const h1 = "2f74a681411091aef287896b83aca56c87cf2afa";
const baseline = "016215583fbca0ffc58b45cb0439497e51c9c6fb";
const proof = "proof/growth/2026-10-25-n-phases";
const checks = [];

const git = (args, options = {}) => execFileSync("git", args, {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
  ...options,
});

function blob(commit, path) {
  return execFileSync("git", ["show", `${commit}:${path}`], {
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

function check(name, fn) {
  try {
    const detail = fn();
    checks.push({ name, pass: true, detail });
  } catch (error) {
    checks.push({ name, pass: false, detail: error.message });
  }
}

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function inspectPng(bytes, screenshot, label) {
  need(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `${label}: PNG signature mismatch`);
  need(bytes.readUInt32BE(16) === screenshot.width, `${label}: PNG width mismatch`);
  need(bytes.readUInt32BE(20) === screenshot.height, `${label}: PNG height mismatch`);
  need(bytes.length === screenshot.bytes, `${label}: byte count mismatch`);
  need(sha256(bytes) === screenshot.sha256, `${label}: SHA-256 mismatch`);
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

function verifyRunSet(result, expected) {
  need(result.runs.length === expected.length, `expected ${expected.length} runs, got ${result.runs.length}`);
  for (let i = 0; i < expected.length; i += 1) {
    const run = result.runs[i];
    const target = expected[i];
    need(run.name === target.name, `run ${i + 1}: expected ${target.name}, got ${run.name}`);
    need(run.viewport.width === target.width && run.viewport.height === target.height, `${run.name}: viewport mismatch`);
    need(run.checks.length === target.checkCount, `${run.name}: expected ${target.checkCount} checks, got ${run.checks.length}`);
    need(run.checks.every((item) => item.pass === true), `${run.name}: one or more checks failed`);
    for (const id of target.checkIds) need(run.checks.some((item) => item.id === id && item.pass === true), `${run.name}: missing passing check ${id}`);
    const overflow = run.checks.find((item) => item.id === "no-page-width-horizontal-overflow");
    need(overflow?.overflow === false, `${run.name}: page width overflows`);
    need(run.screenshots.length === target.screenshots, `${run.name}: capture count mismatch`);
  }
  need(result.browserErrors.length === 0, `browser errors: ${JSON.stringify(result.browserErrors)}`);
}

function verifyCaptures(result, directory, total) {
  const screenshots = result.screenshots;
  need(screenshots.length === total, `expected ${total} captures, got ${screenshots.length}`);
  const unique = new Set();
  for (const shot of screenshots) {
    need(!shot.file.includes("..") && !shot.file.startsWith("/"), `unsafe screenshot path ${shot.file}`);
    need(!unique.has(shot.file), `duplicate screenshot ${shot.file}`);
    unique.add(shot.file);
    const bytes = blob(h1, `${proof}/${directory}/${shot.file}`);
    inspectPng(bytes, shot, shot.file);
    const runName = shot.file.split("/")[1];
    const run = result.runs.find((candidate) => candidate.name === runName);
    need(run, `capture is not associated with a run: ${shot.file}`);
    need(shot.width === run.viewport.width && shot.height === run.viewport.height, `${shot.file}: recorded dimensions do not match viewport`);
  }
  for (const run of result.runs) {
    const runShots = screenshots.filter((shot) => shot.file.startsWith(`runs/${run.name}/`) || shot.file.startsWith(`runs-red/${run.name}/`));
    need(runShots.length === run.screenshots.length, `${run.name}: flat and per-run capture lists differ`);
  }
  return `${screenshots.length} captures, PNG dimensions and SHA-256 match committed blobs`;
}

check("pinned commits exist and H0 is an ancestor of H1", () => {
  for (const commit of [h0, h1, baseline]) git(["cat-file", "-e", `${commit}^{commit}`]);
  git(["merge-base", "--is-ancestor", h0, h1]);
  return `H0 ${h0} -> H1 ${h1}; red baseline ${baseline}`;
});

const h0Paths = git(["diff-tree", "--no-commit-id", "--name-only", "-r", `${h0}^`, h0])
  .trim()
  .split(/\r?\n/)
  .filter(Boolean);
const electricalCodePaths = h0Paths.filter((path) => path.startsWith("src/studio/industries/electrical/") || path === "src/studio/industries/industryDrafts.css");

check("H1 keeps every H0 electrical code and test blob unchanged", () => {
  need(electricalCodePaths.length >= 10, `only ${electricalCodePaths.length} H0 electrical paths found`);
  const changedAfterH0 = git(["diff", "--name-only", h0, h1]).trim().split(/\r?\n/).filter(Boolean);
  const overlap = changedAfterH0.filter((path) => electricalCodePaths.includes(path));
  need(overlap.length === 0, `electrical code changed in H1: ${overlap.join(", ")}`);
  for (const path of electricalCodePaths) need(blob(h0, path).equals(blob(h1, path)), `blob differs: ${path}`);
  return `${electricalCodePaths.length} code/test/style paths match byte-for-byte`;
});

check("H0 red-before and green unit logs show the expected failure and recovery", () => {
  const red = textAt(h0, `${proof}/h0/N-07-red-before.log`);
  const green = textAt(h0, `${proof}/h0/N-07-green.log`);
  need(/fail [1-9]\d*/.test(red), "red-before log has no failing tests");
  need(/fail 0/.test(green), "green unit log is not clean");
  need(/pass 78\b/.test(green), "green unit log does not record all 78 passing tests");
  return "red-before failed; 78 green unit tests passed";
});

const green = jsonAt(h1, `${proof}/browser/N-07-green.json`);
check("green browser proof passes at desktop and tablet with a separate phone-width diagnostic", () => {
  need(green.schema === "xray.electrical.n07-phase-equipment/v1", "green schema mismatch");
  need(green.mode === "green" && green.result === "PASS", "green result is not PASS");
  need(green.source.commit === h0 && green.source.changes === "", "green source does not pin clean H0");
  verifyRunSet(green, [
    { name: "desktop-1280x800", width: 1280, height: 800, screenshots: 6, checkCount: 7, checkIds: ["synthetic-board-imported", "circuit-way-phases-and-file-line-source-imported", "board-way-counts-and-spare-numbers-rendered", "way-equipment-and-sourced-rating-rendered", "phase-mismatch-names-board-way-and-both-phases", "phases-equipment-and-sources-survive-reload", "no-page-width-horizontal-overflow"] },
    { name: "tablet-834x1112", width: 834, height: 1112, screenshots: 6, checkCount: 7, checkIds: ["synthetic-board-imported", "circuit-way-phases-and-file-line-source-imported", "board-way-counts-and-spare-numbers-rendered", "way-equipment-and-sourced-rating-rendered", "phase-mismatch-names-board-way-and-both-phases", "phases-equipment-and-sources-survive-reload", "no-page-width-horizontal-overflow"] },
    { name: "mobile-390x844", width: 390, height: 844, screenshots: 6, checkCount: 7, checkIds: ["synthetic-board-imported", "circuit-way-phases-and-file-line-source-imported", "board-way-counts-and-spare-numbers-rendered", "way-equipment-and-sourced-rating-rendered", "phase-mismatch-names-board-way-and-both-phases", "phases-equipment-and-sources-survive-reload", "no-page-width-horizontal-overflow"] },
  ]);
  for (const run of green.runs) {
    const mismatch = run.checks.find((item) => item.id === "phase-mismatch-names-board-way-and-both-phases");
    need(/C1/.test(mismatch.sentence) && /DB-1 way 1/.test(mismatch.sentence) && /L1/.test(mismatch.sentence) && /L2/.test(mismatch.sentence), `${run.name}: mismatch finding is incomplete`);
    const equipment = run.checks.find((item) => item.id === "way-equipment-and-sourced-rating-rendered");
    need(equipment.equipment.includes("SYNTHETIC TEST TABLE - not a standard"), `${run.name}: synthetic source label missing`);
  }
  return "desktop/tablet acceptance: 14 checks; phone-width diagnostic: 7 checks; 0 browser errors";
});

check("green captures match every committed PNG hash and viewport", () => verifyCaptures(green, "h1", 18));

const red = jsonAt(h1, `${proof}/browser/N-07-red.json`);
check("expected-red baseline refuses phase and equipment import at desktop and tablet", () => {
  need(red.schema === green.schema, "red schema mismatch");
  need(red.mode === "expect-red" && red.result === "EXPECTED RED: baseline refuses N-07 phase/equipment import", "red result mismatch");
  need(red.source.commit === baseline && red.source.changes === "", "red source does not pin the clean review baseline");
  verifyRunSet(red, [
    { name: "desktop-1280x800", width: 1280, height: 800, screenshots: 1, checkCount: 4, checkIds: ["synthetic-board-imported", "new-columns-refused", "refusal-state-survives-reload", "no-page-width-horizontal-overflow"] },
    { name: "tablet-834x1112", width: 834, height: 1112, screenshots: 1, checkCount: 4, checkIds: ["synthetic-board-imported", "new-columns-refused", "refusal-state-survives-reload", "no-page-width-horizontal-overflow"] },
  ]);
  return "2 expected-red runs, 8 checks, 0 browser errors";
});

check("expected-red captures match every committed PNG hash and viewport", () => verifyCaptures(red, "h1", 2));

check("step record names the exact H0/H1 commits, requirement, evidence and limits", () => {
  const path = `${proof}/steps/N-07.md`;
  const step = readFileSync(resolve(root, path), "utf8");
  for (const required of [
    "Acceptance: **\"Ways, phases and equipment reconcile connected circuits.\"**",
    h0,
    h1,
    "N-07-green.json",
    "N-07-red.json",
    "## Limits",
    "phase-load balance",
    "wiring rule or standard",
    "does not select equipment",
    "qualified electrical designer",
  ]) need(step.includes(required), `step is missing ${JSON.stringify(required)}`);
  return path;
});

check("H1 register and generated catalogue keep N-07 partial and unticked", () => {
  const register = textAt(h1, "PROFESSIONAL-A-Z-CHECKLIST.md");
  const row = register.split(/\r?\n/).find((line) => line.startsWith("- [ ] **N-07 "));
  need(row, "N-07 is missing or checked in the register");
  need(row.includes("State: partial"), "N-07 register state is not partial");
  need(row.includes(`${proof}/steps/N-07.md`), "N-07 register does not cite its proof");

  const records = csvRecords(textAt(h1, "public/industry-coverage/requirements.csv"));
  const csvRow = records.find((record) => record[0] === "N-07");
  need(csvRow && csvRow[4] === "partial", "generated requirements catalogue does not mark N-07 partial");
  need(csvRow[6]?.includes(`${proof}/steps/N-07.md`), "generated catalogue does not cite N-07 proof");
  const dataRows = records.filter((record) => /^[A-Z]{1,2}-\d{2}$/.test(record[0] ?? ""));
  const verified = dataRows.filter((record) => record[4] === "verified").length;
  const validation = jsonAt(h1, "planning/professional-coverage/validation.json");
  need(dataRows.length === validation.requirements && dataRows.length === 375, `expected 375 catalogue rows, got ${dataRows.length}`);
  need(verified === validation.verifiedRequirements && verified === 55, `verified count mismatch: CSV ${verified}, validation ${validation.verifiedRequirements}`);
  return `N-07 partial; ${verified} verified of ${dataRows.length}; generated CSV agrees`;
});

check("walkthrough records N-07 and its honest partial boundary", () => {
  const walkthrough = readFileSync(resolve(root, "walkthrough.md"), "utf8");
  const entry = walkthrough.split(/(?=^## )/m).find((section) => section.startsWith("## 2026-10-25 - N-07 Panel and switchboard schedules: partial to partial"));
  need(entry, "N-07 walkthrough entry missing");
  need(entry.includes(h0) && entry.includes(h1), "walkthrough does not pin H0 and H1");
  need(entry.includes("verification.log"), "walkthrough does not reference the H2 verification log");
  need(entry.toLowerCase().includes("phase-load balance") && entry.toLowerCase().includes("qualified review"), "walkthrough omits remaining limits");
  need(entry.includes("Jev review is pending"), "walkthrough does not state review is pending");
  need(entry.includes("Files changed:") && entry.includes("Commands:") && entry.includes("Desktop screenshot:") && entry.includes("Tablet screenshot:"), "walkthrough omits files, commands or required screenshots");
  return "partial-to-partial entry with pinned commits and limits";
});

const failures = checks.filter((item) => !item.pass);
for (const item of checks) {
  console.log(`${item.pass ? "PASS" : "FAIL"} ${item.name} - ${item.detail}`);
}
console.log(`\n${failures.length === 0 ? "PASS" : "FAIL"} ${checks.length - failures.length}/${checks.length} checks, ${failures.length} failures`);
if (failures.length) process.exitCode = 1;
