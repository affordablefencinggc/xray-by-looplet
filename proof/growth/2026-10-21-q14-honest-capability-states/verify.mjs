import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const packageDir = import.meta.dirname;
const repoRoot = resolve(packageDir, "..", "..", "..");
const sourceCommit = "267b45af7473d862683cac11a5f73a60892ace79";
const finalCommit = "e8213238b61cede84b9130d3b5566539dc4f8ee3";
const evidence = JSON.parse(readFileSync(resolve(packageDir, "browser/four-states.json"), "utf8"));
const browserLog = readFileSync(resolve(packageDir, "browser/four-states.log"), "utf8");
const testsLog = readFileSync(resolve(packageDir, "tests/coverage-tests.log"), "utf8");
const harness = readFileSync(resolve(packageDir, "browser/four-states.mjs"), "utf8");
const finalEvidence = JSON.parse(readFileSync(resolve(packageDir, "browser/final-state.json"), "utf8"));
const finalLog = readFileSync(resolve(packageDir, "browser/final-state.log"), "utf8");
const finalTestsLog = readFileSync(resolve(packageDir, "tests/coverage-tests-final.log"), "utf8");
const buildLog = readFileSync(resolve(packageDir, "tests/typecheck-and-build.log"), "utf8");
const finalHarness = readFileSync(resolve(packageDir, "browser/final-state.mjs"), "utf8");
const finalProofRecord = readFileSync(resolve(packageDir, "steps/Q-14.md"), "utf8");
const finalReport = readFileSync(resolve(repoRoot, "public/industry-coverage/index.html"), "utf8");
const finalCatalogueText = readFileSync(resolve(repoRoot, "public/industry-coverage/catalogue.json"), "utf8");
const finalChecklist = readFileSync(resolve(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md"), "utf8").replace(/\r\n/g, "\n");
const finalCatalogue = JSON.parse(finalCatalogueText);
const finalItems = finalCatalogue.categories.flatMap((category) => category.items);
const finalValues = stateCountsOf(finalItems);
const finalChecked = finalItems.filter((item) => item.checked).length;
const finalChecklistRows = [...finalChecklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm)].map((match) => ({
  checked: match[1] === "x",
  id: match[2],
  state: match[3],
}));
const finalChecklistValues = stateCountsOf(finalChecklistRows);
const finalChecklistChecked = finalChecklistRows.filter((row) => row.checked).length;
const finalChecklistQ05 = finalChecklistRows.find((row) => row.id === "Q-05");
const finalChecklistQ14 = finalChecklistRows.find((row) => row.id === "Q-14");
const finalChecklistZ12 = finalChecklistRows.find((row) => row.id === "Z-12");
const finalValidation = JSON.parse(readFileSync(resolve(repoRoot, "planning/professional-coverage/validation.json"), "utf8"));
const finalCrosswalk = readFileSync(resolve(repoRoot, "planning/professional-coverage/audit-crosswalk.test.mjs"), "utf8");
const checks = [];
let failures = 0;

function check(name, fn) {
  try {
    const detail = fn();
    checks.push("PASS " + name + (detail ? " - " + detail : ""));
  } catch (error) {
    checks.push("FAIL " + name + " - " + (error instanceof Error ? error.message : String(error)));
    failures += 1;
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function gitText(args) {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 60_000 }).trim();
  } catch {
    return null;
  }
}

function gitShow(path) {
  return execFileSync("git", ["show", sourceCommit + ":" + path], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
}

function gitShowAt(commit, path) {
  return execFileSync("git", ["show", commit + ":" + path], {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
}

function pngDimensions(bytes) {
  assert.ok(bytes.length >= 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", "PNG signature");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function asciiOnly(text) {
  return [...text].every((character) => character === "\n" || character === "\r" || character === "\t" || character.codePointAt(0) <= 126);
}

function stateCountsOf(rows) {
  return Object.fromEntries(
    ["verified", "partial", "planned", "gap", "dependency-blocked", "failed", "in-progress", "not-assessed"].map((state) => [
      state,
      rows.filter((row) => row.state === state).length,
    ]),
  );
}

const sourceFiles = (gitText(["show", "--name-only", "--format=", sourceCommit]) ?? "")
  .split(/\r?\n/)
  .filter(Boolean)
  .sort();
const expectedFiles = [
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "planning/professional-coverage/assessment.mjs",
  "planning/professional-coverage/assessment.test.mjs",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/generate.mjs",
  "planning/professional-coverage/public-assets.test.mjs",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/index.html",
  "public/industry-coverage/requirements.csv",
].sort();
const sourceReport = gitShow("public/industry-coverage/index.html");
const sourceCatalogueText = gitShow("public/industry-coverage/catalogue.json");
const sourceChecklist = gitShow("PROFESSIONAL-A-Z-CHECKLIST.md");
const sourceCatalogue = JSON.parse(sourceCatalogueText);
const sourceItems = sourceCatalogue.categories.flatMap((category) => category.items);
const sourceValues = stateCountsOf(sourceItems);
const sourceChecked = sourceItems.filter((item) => item.checked).length;
const sourceQ05 = sourceItems.find((item) => item.id === "Q-05");
const sourceQ14 = sourceItems.find((item) => item.id === "Q-14");
const checklistRows = [...sourceChecklist.matchAll(/^- \[( |x)\] \*\*([A-Z]{1,2}-\d{2})\b[^\n]*?State: ([a-z-]+)/gm)].map((match) => ({
  checked: match[1] === "x",
  id: match[2],
  state: match[3],
}));
const checklistValues = stateCountsOf(checklistRows);
const checklistChecked = checklistRows.filter((row) => row.checked).length;
const checklistQ05 = checklistRows.find((row) => row.id === "Q-05");
const checklistQ14 = checklistRows.find((row) => row.id === "Q-14");
const sourceStylePairs = {
  planned: "rgb(238, 241, 227)|rgb(174, 189, 119)",
  partial: "rgb(255, 243, 215)|rgb(216, 187, 117)",
  failed: "rgb(247, 230, 228)|rgb(217, 165, 160)",
  verified: "rgb(231, 241, 233)|rgb(145, 185, 156)",
};

check("source commit resolves to the Q-14 code commit", () => {
  const resolved = gitText(["rev-parse", sourceCommit + "^{commit}"]);
  assert.equal(resolved, sourceCommit);
  return sourceCommit;
});
check("source commit is on the expected branch history", () => {
  assert.notEqual(gitText(["merge-base", "--is-ancestor", sourceCommit, "HEAD"]), null);
  const branch = gitText(["rev-parse", "--abbrev-ref", "HEAD"]);
  assert.ok(branch, "branch");
  return branch;
});
check("source commit subject is the Q-14 code change", () => {
  const subject = gitText(["log", "-1", "--format=%s", sourceCommit]);
  assert.equal(subject, "feat(q14): add planned capability state and distinct state styling");
  return subject;
});
check("source commit contains exactly the nine reviewed files", () => {
  assert.deepEqual(sourceFiles, expectedFiles);
  return sourceFiles.length + " files";
});
check("source commit changes the planned-state parser and generator", () => {
  assert.ok(gitShow("planning/professional-coverage/assessment.mjs").includes("'planned'"));
  assert.ok(gitShow("planning/professional-coverage/generate.mjs").includes("{id:'planned'"));
  assert.ok(gitShow("planning/professional-coverage/generate.mjs").includes('.state-count[data-state="planned"]'));
  return "planned state + distinct CSS";
});
check("source commit binds the planned state to tests", () => {
  assert.ok(gitShow("planning/professional-coverage/assessment.test.mjs").includes("planned rows are accepted"));
  assert.ok(gitShow("planning/professional-coverage/audit-crosswalk.test.mjs").includes("planned (\\d+)"));
  assert.ok(gitShow("planning/professional-coverage/public-assets.test.mjs").includes("'planned'"));
  return "assessment, crosswalk and report tests";
});
check("source checklist has 375 A-Z requirement rows", () => {
  assert.equal(checklistRows.length, 375);
  assert.equal(new Set(checklistRows.map((row) => row.id)).size, 375);
  return "375 unique rows";
});
check("source checklist row states match the committed catalogue", () => {
  assert.deepEqual(checklistValues, sourceValues);
  assert.equal(checklistChecked, sourceChecked);
  assert.equal(checklistQ05.state, "planned");
  assert.equal(checklistQ05.checked, false);
  assert.equal(checklistQ14.state, "partial");
  assert.equal(checklistQ14.checked, false);
  return JSON.stringify(sourceValues);
});
check("source catalogue has the expected state totals", () => {
  assert.equal(sourceItems.length, 375);
  assert.equal(sourceValues.verified, 14);
  assert.equal(sourceValues.partial, 94);
  assert.equal(sourceValues.planned, 1);
  assert.equal(sourceValues.gap, 233);
  assert.equal(sourceValues.failed, 1);
  assert.equal(sourceChecked, 14);
  assert.equal(sourceQ05.state, "planned");
  assert.equal(sourceQ05.checked, false);
  assert.equal(sourceQ14.state, "partial");
  assert.equal(sourceQ14.checked, false);
  return "14 verified / 94 partial / 1 planned / 233 gap / 1 failed; 14 checked";
});
check("source checklist summary table matches row-level states", () => {
  const summary = Object.fromEntries(
    [...sourceChecklist.matchAll(/^\| (verified|in-progress|partial|planned|dependency-blocked|failed|gap|not-assessed) \| (\d+) \|/gm)].map(
      (match) => [match[1], Number(match[2])],
    ),
  );
  assert.deepEqual(summary, sourceValues);
  return JSON.stringify(summary);
});
check("source checklist reconciliation matches row-level states", () => {
  const match = sourceChecklist.match(
    /Current reconciliation, 2026-10-21: \*\*(\d+) \/ (\d+) state coverage = (\d+) verified \+ (\d+) partial\*\*; planned (\d+), gaps (\d+), in-progress (\d+), dependency-blocked (\d+), failed (\d+), not-assessed (\d+)\./,
  );
  assert.ok(match, "reconciliation line");
  assert.deepEqual(match.slice(1).map(Number), [
    sourceValues.verified + sourceValues.partial,
    sourceItems.length,
    sourceValues.verified,
    sourceValues.partial,
    sourceValues.planned,
    sourceValues.gap,
    sourceValues["in-progress"],
    sourceValues["dependency-blocked"],
    sourceValues.failed,
    sourceValues["not-assessed"],
  ]);
  return match[0].slice(0, 96) + "...";
});
check("Q-05 is a genuine planned row with a named plan", () => {
  const row = sourceChecklist.split("\n").find((line) => line.startsWith("- [ ] **Q-05"));
  assert.ok(row, "Q-05 row");
  assert.ok(row.includes("State: planned (planned 2026-10-21)."));
  assert.ok(row.includes("Planned slice:"));
  assert.ok(row.includes("Acceptance target:"));
  assert.ok(row.includes("No rule-set contract"));
  return "planned, unchecked, no implementation";
});
check("Q-14 remains an honest unchecked partial at the source commit", () => {
  const row = sourceChecklist.split("\n").find((line) => line.startsWith("- [ ] **Q-14"));
  assert.ok(row, "Q-14 row");
  assert.ok(row.includes("State: partial (rechecked 2026-10-21)."));
  assert.ok(row.includes("planning/professional-coverage/assessment.mjs"));
  assert.ok(row.includes("no executed browser proof yet"));
  return "partial, unchecked, proof pending";
});
check("source report carries all eight state cards", () => {
  assert.equal((sourceReport.match(/class="state-count"/g) ?? []).length, 8);
  for (const [state, count, label] of [
    ["planned", 1, "Planned"],
    ["partial", 94, "Partial"],
    ["failed", 1, "Failed"],
    ["verified", 14, "Verified"],
  ]) {
    assert.ok(
      sourceReport.includes(`<div class="state-count" data-state="${state}"><div><strong>${count}</strong><span>${label}</span>`),
      state + " card",
    );
  }
  return "planned 1, partial 94, failed 1, verified 14";
});
check("source report offers the planned state filter option", () => {
  assert.ok(sourceReport.includes('<option value="planned">Planned (1)</option>'));
  for (const [state, count, label] of [
    ["partial", 94, "Partial"],
    ["failed", 1, "Failed"],
    ["verified", 14, "Verified"],
  ]) {
    assert.ok(sourceReport.includes(`<option value="${state}">${label} (${count})</option>`));
  }
  return "planned/partial/failed/verified options";
});
check("source report gives the four required states distinct CSS", () => {
  const expected = {
    planned: ["#eef1e3", "#aebd77"],
    partial: ["#fff3d7", "#d8bb75"],
    failed: ["#f7e6e4", "#d9a5a0"],
    verified: ["#e7f1e9", "#91b99c"],
  };
  for (const [state, [background, border]] of Object.entries(expected)) {
    assert.ok(sourceReport.includes(`.state-count[data-state="${state}"]{background:${background};border-color:${border}}`));
    assert.ok(sourceReport.includes(`.requirement[data-state="${state}"] .state{background:${background};border-color:${border}}`));
  }
  return "four card and badge color pairs";
});
check("source report carries Q-05 planned and Q-14 partial rows", () => {
  assert.ok(sourceReport.includes('<article id="requirement-Q-05" class="requirement" data-state="planned" data-checked="false"'));
  assert.ok(sourceReport.includes('<article id="requirement-Q-14" class="requirement" data-state="partial" data-checked="false"'));
  assert.ok(sourceReport.includes("Planned slice:"));
  return "Q-05 planned; Q-14 partial";
});
check("source report has no replacement characters or mojibake sequences", () => {
  for (const [name, text] of [["report", sourceReport], ["catalogue", sourceCatalogueText]]) {
    assert.ok(!text.includes("\uFFFD"), name + " replacement character");
    assert.ok(!text.includes("\u00C3"), name + " mojibake sequence");
    assert.ok(!text.includes("\u00E2\u20AC"), name + " mojibake sequence");
  }
  return "no U+FFFD, no C3, no E2 80";
});
check("evidence source points at the committed code and a clean source tree", () => {
  assert.equal(evidence.schema, "xray.q14.four-state-visibility/v1");
  assert.equal(evidence.phase, "source");
  assert.equal(evidence.result, "PASS");
  assert.equal(evidence.source.commit, sourceCommit);
  assert.equal(evidence.source.subject, "feat(q14): add planned capability state and distinct state styling");
  assert.equal(evidence.source.changes, "");
  assert.ok(evidence.startedAt && evidence.completedAt && evidence.completedAt >= evidence.startedAt);
  assert.equal(evidence.browser.channel, "chrome");
  assert.equal(evidence.browser.headless, true);
  assert.ok(evidence.browser.version);
  return evidence.browser.version;
});
check("evidence expected counts match the source catalogue and checklist", () => {
  assert.deepEqual(evidence.expected.stateCounts, sourceValues);
  assert.equal(evidence.expected.requirements, sourceItems.length);
  assert.equal(evidence.expected.checked, sourceChecked);
  assert.deepEqual(evidence.expected.requiredStates, ["planned", "partial", "failed", "verified"]);
  assert.deepEqual(evidence.expected.q05, { state: "planned", checked: false });
  assert.deepEqual(evidence.expected.q14, { state: "partial", checked: false });
  return "375 requirements, 14 checked";
});
check("evidence report and input hashes match the source commit", () => {
  assert.equal(evidence.report.bytes, Buffer.byteLength(sourceReport));
  assert.equal(evidence.report.sha256, sha256(Buffer.from(sourceReport)));
  assert.equal(evidence.report.catalogueBytes, Buffer.byteLength(sourceCatalogueText));
  assert.equal(evidence.report.catalogueSha256, sha256(Buffer.from(sourceCatalogueText)));
  assert.equal(evidence.report.checklistBytes, Buffer.byteLength(sourceChecklist));
  assert.equal(evidence.report.checklistSha256, sha256(Buffer.from(sourceChecklist)));
  assert.equal(evidence.report.catalogueRevision, sourceCatalogue.revision);
  return evidence.report.sha256.slice(0, 16);
});
check("working report, catalogue and checklist match the clean final-state evidence", () => {
  assert.equal(sha256(readFileSync(resolve(repoRoot, "public/industry-coverage/index.html"))), finalEvidence.report.sha256);
  assert.equal(sha256(readFileSync(resolve(repoRoot, "public/industry-coverage/catalogue.json"))), finalEvidence.report.catalogueSha256);
  assert.equal(sha256(Buffer.from(finalChecklist)), finalEvidence.report.checklistSha256);
  assert.equal(finalEvidence.report.catalogueRevision, finalCatalogue.revision);
  assert.equal(sha256(Buffer.from(gitShowAt(finalCommit, "public/industry-coverage/index.html"))), finalEvidence.report.sha256);
  assert.equal(sha256(Buffer.from(gitShowAt(finalCommit, "public/industry-coverage/catalogue.json"))), finalEvidence.report.catalogueSha256);
  assert.equal(sha256(Buffer.from(gitShowAt(finalCommit, "PROFESSIONAL-A-Z-CHECKLIST.md"))), finalEvidence.report.checklistSha256);
  assert.notEqual(finalEvidence.report.sha256, sha256(Buffer.from(sourceReport)), "the final report is not the source report");
  assert.notEqual(sha256(Buffer.from(finalChecklist)), sha256(Buffer.from(sourceChecklist)), "the final checklist is not the source checklist");
  return "final report and checklist are the blobs committed at " + finalCommit.slice(0, 8);
});
check("evidence contains two viewport runs", () => {
  assert.equal(evidence.runs.length, 2);
  assert.deepEqual(evidence.runs.map((run) => run.name), ["desktop-1280x800", "tablet-834x1112"]);
  assert.deepEqual(evidence.runs.map((run) => run.viewport), [
    { width: 1280, height: 800 },
    { width: 834, height: 1112 },
  ]);
  return "desktop 1280x800; tablet 834x1112";
});
check("each run records eight state cards with matching counts", () => {
  for (const run of evidence.runs) {
    assert.equal(run.guide.cardCount, 8);
    assert.equal(run.guide.cards.reduce((sum, card) => sum + card.count, 0), 375);
    for (const state of Object.keys(sourceValues)) {
      const card = run.guide.cards.find((candidate) => candidate.state === state);
      assert.ok(card, run.name + " card " + state);
      assert.equal(card.count, sourceValues[state], run.name + " count " + state);
      assert.ok(card.description.length > 20, run.name + " description " + state);
    }
    assert.ok(run.guide.header.includes("Acceptance rows checked"));
    assert.ok(run.guide.header.includes("Rows assessed as verified"));
  }
  return "8 cards x 2 viewports";
});
check("each run shows the four required labels and filter options", () => {
  for (const run of evidence.runs) {
    for (const [state, label, count] of [
      ["planned", "Planned", 1],
      ["partial", "Partial", 94],
      ["failed", "Failed", 1],
      ["verified", "Verified", 14],
    ]) {
      assert.equal(run.guide.cards.find((card) => card.state === state).label, label);
      assert.ok(run.guide.options.some((option) => option.value === state && option.text === `${label} (${count})`));
    }
    assert.deepEqual(run.guide.requiredCards, ["planned", "partial", "failed", "verified"]);
  }
  return "Planned, Partial, Failed, Verified";
});
check("the four required state cards are visually distinct", () => {
  for (const run of evidence.runs) {
    assert.equal(new Set(run.guide.requiredCardStylePairs).size, 4);
    assert.equal(new Set(run.guide.requiredCardDescriptions).size, 4);
    for (const state of ["planned", "partial", "failed", "verified"]) {
      const card = run.guide.cards.find((candidate) => candidate.state === state);
      assert.equal(`${card.style.background}|${card.style.border}`, sourceStylePairs[state]);
    }
  }
  return "four unique card color pairs";
});
check("each state filter shows exactly the matching rows", () => {
  for (const run of evidence.runs) {
    for (const [state, count] of [
      ["planned", 1],
      ["partial", 94],
      ["failed", 1],
      ["verified", 14],
    ]) {
      const filter = run.filters[state];
      assert.equal(filter.count, count);
      assert.equal(filter.visible, count);
      assert.equal(filter.allMatch, true);
      assert.equal(filter.results, `Showing ${count} of 375`);
      assert.equal(filter.visibleIds.length, count);
    }
    assert.equal(run.reset.visible, 375);
    assert.equal(run.reset.results, "Showing 375 of 375");
  }
  return "1 / 94 / 1 / 14 and reset 375";
});
check("representative rows bind each state to real content", () => {
  for (const run of evidence.runs) {
    const expected = {
      planned: { id: "Q-05", checked: "false", badge: "planned" },
      partial: { id: "Q-01", checked: "false", badge: "partial" },
      failed: { id: "Q-13", checked: "false", badge: "failed" },
      verified: { id: "Q-03", checked: "true", badge: "verified" },
    };
    for (const [state, wanted] of Object.entries(expected)) {
      const row = run.representatives[state];
      assert.equal(row.id, wanted.id);
      assert.equal(row.state, state);
      assert.equal(row.checked, wanted.checked);
      assert.equal(row.badge, wanted.badge);
      assert.ok(row.badgeStyle);
    }
    const planned = run.representatives.planned;
    assert.equal(planned.textIncludesPlannedSlice, true);
    assert.equal(planned.textIncludesNoRuleSet, true);
    assert.equal(new Set(["planned", "partial", "failed", "verified"].map((state) => run.representatives[state].badge)).size, 4);
    assert.equal(
      new Set(["planned", "partial", "failed", "verified"].map((state) => `${run.representatives[state].badgeStyle.background}|${run.representatives[state].badgeStyle.border}`)).size,
      4,
    );
  }
  return "Q-05, Q-01, Q-13, Q-03 with four badge colors";
});
check("every run carries five named captures", () => {
  for (const run of evidence.runs) {
    assert.deepEqual(run.screenshots, [
      `runs/${run.name}/01-state-guide.png`,
      `runs/${run.name}/02-planned.png`,
      `runs/${run.name}/03-partial.png`,
      `runs/${run.name}/04-failed.png`,
      `runs/${run.name}/05-verified.png`,
    ]);
  }
  return "5 captures x 2 viewports";
});
check("all ten screenshots are valid, correctly sized and hashed", () => {
  assert.equal(evidence.screenshots.length, 10);
  assert.equal(new Set(evidence.screenshots.map((screenshot) => screenshot.file)).size, 10);
  assert.equal(new Set(evidence.screenshots.map((screenshot) => screenshot.sha256)).size, 10);
  for (const screenshot of evidence.screenshots) {
    const bytes = readFileSync(resolve(packageDir, screenshot.file));
    const dimensions = pngDimensions(bytes);
    assert.equal(dimensions.width, screenshot.width);
    assert.equal(dimensions.height, screenshot.height);
    assert.equal(bytes.length, screenshot.bytes);
    assert.equal(sha256(bytes), screenshot.sha256);
    assert.deepEqual(screenshot.viewport, screenshot.width === 1280 ? { width: 1280, height: 800 } : { width: 834, height: 1112 });
  }
  assert.equal(evidence.screenshots.filter((screenshot) => screenshot.width === 1280 && screenshot.height === 800).length, 5);
  assert.equal(evidence.screenshots.filter((screenshot) => screenshot.width === 834 && screenshot.height === 1112).length, 5);
  return "1280x800 x5; 834x1112 x5";
});
check("browser console and page errors are zero", () => {
  assert.deepEqual(evidence.browserErrors, []);
  for (const run of evidence.runs) assert.deepEqual(run.browserErrors, []);
  return "zero errors";
});
check("browser log records the code commit, clean tree and pass", () => {
  assert.ok(browserLog.includes(sourceCommit));
  assert.ok(browserLog.includes("feat(q14): add planned capability state and distinct state styling"));
  assert.ok(browserLog.includes("(clean)"));
  assert.ok(browserLog.includes("exit: 0"));
  assert.ok(browserLog.includes("[desktop-1280x800] guide 8 cards; planned 1, partial 94, failed 1, verified 14"));
  assert.ok(browserLog.includes("[tablet-834x1112] guide 8 cards; planned 1, partial 94, failed 1, verified 14"));
  assert.ok(browserLog.includes("Q-14 PASS: four capability states visibly distinct at both viewports"));
  assert.ok(asciiOnly(browserLog));
  return "exit 0; both viewports; PASS";
});
check("tests log records 32 of 32 passes at the code commit", () => {
  assert.ok(testsLog.includes(sourceCommit));
  assert.ok(testsLog.includes("feat(q14): add planned capability state and distinct state styling"));
  assert.ok(testsLog.includes("(clean)"));
  assert.ok(testsLog.includes("INFO tests 32"));
  assert.ok(testsLog.includes("INFO pass 32"));
  assert.ok(testsLog.includes("INFO fail 0"));
  assert.ok(testsLog.includes("exit: 0"));
  assert.ok(asciiOnly(testsLog));
  return "32/32, exit 0";
});
check("new proof harness and evidence files are ASCII", () => {
  for (const [name, text] of [["harness", harness], ["browser log", browserLog], ["tests log", testsLog], ["evidence", JSON.stringify(evidence)]]) {
    assert.ok(asciiOnly(text), name + " contains non-ASCII");
  }
  return "harness, logs and evidence";
});
check("evidence report, catalogue and checklist paths are the reviewed artifacts", () => {
  assert.equal(evidence.report.path, "public/industry-coverage/index.html");
  assert.equal(evidence.report.cataloguePath, "public/industry-coverage/catalogue.json");
  assert.equal(evidence.report.checklistPath, "PROFESSIONAL-A-Z-CHECKLIST.md");
  return "public register only; no customer fixture";
});
check("source checklist includes Q-14 code paths and pending proof wording", () => {
  const row = sourceChecklist.split("\n").find((line) => line.startsWith("- [ ] **Q-14"));
  assert.ok(row.includes("planning/professional-coverage/generate.mjs"));
  assert.ok(row.includes("planned option is not this"));
  return "Q-14 partial at source";
});

check("final evidence records the pass at the clean proof commit", () => {
  assert.equal(finalEvidence.schema, "xray.q14.four-state-visibility/v1");
  assert.equal(finalEvidence.phase, "final");
  assert.equal(finalEvidence.result, "PASS");
  assert.equal(finalEvidence.source.commit, finalCommit);
  assert.equal(finalEvidence.source.codeCommit, sourceCommit);
  assert.equal(finalEvidence.source.subject, "proof(q14): verify four distinct capability states");
  assert.equal(finalEvidence.source.changes, "");
  assert.ok(finalEvidence.startedAt && finalEvidence.completedAt && finalEvidence.completedAt >= finalEvidence.startedAt);
  assert.equal(finalEvidence.browser.channel, "chrome");
  assert.equal(finalEvidence.browser.headless, true);
  assert.equal(finalEvidence.browser.version, evidence.browser.version);
  return "clean proof commit " + finalCommit.slice(0, 8);
});

check("final evidence counts are the post-tick 15 verified / 93 partial", () => {
  const expectedCounts = { verified: 15, partial: 93, planned: 1, gap: 233, "dependency-blocked": 19, failed: 1, "in-progress": 0, "not-assessed": 13 };
  assert.equal(finalEvidence.expected.requirements, 375);
  assert.equal(finalEvidence.expected.checked, 15);
  assert.deepEqual(finalEvidence.expected.stateCounts, expectedCounts);
  assert.deepEqual(finalEvidence.expected.requiredStates, ["planned", "partial", "failed", "verified"]);
  assert.deepEqual(finalEvidence.expected.q05, { state: "planned", checked: false });
  assert.deepEqual(finalEvidence.expected.q14, { state: "verified", checked: true });
  return "375 requirements; 108 / 375 state coverage";
});

check("final checklist ticks Q-14 and preserves Q-05 and Z-12", () => {
  const expectedCounts = { verified: 15, partial: 93, planned: 1, gap: 233, "dependency-blocked": 19, failed: 1, "in-progress": 0, "not-assessed": 13 };
  assert.equal(finalChecklistRows.length, 375);
  assert.deepEqual(finalChecklistValues, expectedCounts);
  assert.equal(finalChecklistChecked, 15);
  assert.equal(finalChecklistQ14?.checked, true);
  assert.equal(finalChecklistQ14?.state, "verified");
  const q14line = finalChecklist.split("\n").find((line) => line.startsWith("- [x] **Q-14"));
  assert.ok(q14line, "Q-14 must be checked");
  assert.ok(q14line.includes("proof/growth/2026-10-21-q14-honest-capability-states/steps/Q-14.md"));
  assert.equal(finalChecklistQ05?.checked, false);
  assert.equal(finalChecklistQ05?.state, "planned");
  assert.equal(finalChecklistZ12?.checked, false);
  assert.equal(finalChecklistZ12?.state, "partial");
  assert.ok(finalChecklist.includes("**108 / 375 state coverage = 15 verified + 93 partial**"));
  assert.ok(finalChecklist.includes("**15 A" + "\u2013" + "Z rows carry a verified state, and 15 rows are ticked:**"));
  assert.ok(finalChecklist.includes("`Q-14`"));
  return "Q-14 verified and checked; Q-05 planned; Z-12 partial";
});

check("final catalogue and validation reflect the tick", () => {
  assert.equal(finalItems.length, 375);
  assert.equal(finalChecked, 15);
  assert.deepEqual(finalValues, { verified: 15, partial: 93, planned: 1, gap: 233, "dependency-blocked": 19, failed: 1, "in-progress": 0, "not-assessed": 13 });
  const q14 = finalItems.find((item) => item.id === "Q-14");
  assert.equal(q14?.state, "verified");
  assert.equal(q14?.checked, true);
  assert.ok(q14?.evidence.includes("proof/growth/2026-10-21-q14-honest-capability-states/steps/Q-14.md"));
  const q05 = finalItems.find((item) => item.id === "Q-05");
  assert.equal(q05?.state, "planned");
  assert.equal(q05?.checked, false);
  assert.equal(finalValidation.verifiedRequirements, 15);
  assert.ok(finalCrosswalk.includes("assert.equal(verified.length, 15);"));
  assert.ok(finalCrosswalk.includes('"Q-03", "Q-14"'));
  assert.ok(finalCrosswalk.includes("assert.equal(validation.verifiedRequirements, 15);"));
  assert.ok(finalCrosswalk.includes("z12?.checked, false"));
  assert.ok(finalCrosswalk.includes('q14?.assessmentText.includes("four unique computed card and badge color pairs")'));
  return "15 checked; validation 15; crosswalk binds Q-14 and keeps Z-12 open";
});

check("final report renders 15/93 and the Q-14 verified row", () => {
  assert.ok(finalReport.includes("<strong>15</strong><span>Acceptance rows checked</span>"));
  assert.ok(finalReport.includes("<strong>15</strong><span>Rows assessed as verified</span>"));
  assert.ok(finalReport.includes('id="requirement-Q-14" class="requirement" data-state="verified" data-checked="true"'));
  assert.ok(finalReport.includes('id="requirement-Q-05" class="requirement" data-state="planned" data-checked="false"'));
  assert.ok(finalReport.includes("Only 15 rows"));
  const q14Article = finalReport.split('id="requirement-Q-14"')[1].split("</article>")[0];
  assert.ok(q14Article.includes("proof/growth/2026-10-21-q14-honest-capability-states/steps/Q-14.md"));
  assert.ok(q14Article.includes("four unique computed card and badge color pairs"));
  assert.ok(q14Article.includes("State: verified"), "Q-14 row must show the verified state");
  assert.ok(!q14Article.includes("no executed browser proof yet"));
  assert.equal((finalReport.match(/class="state-count"/g) ?? []).length, 8);
  return "post-tick report rendered with the proof path";
});

check("final evidence contains two final viewport runs", () => {
  assert.equal(finalEvidence.runs.length, 2);
  assert.deepEqual(finalEvidence.runs.map((run) => run.name), ["final-desktop-1280x800", "final-tablet-834x1112"]);
  assert.deepEqual(finalEvidence.runs.map((run) => run.viewport), [
    { width: 1280, height: 800 },
    { width: 834, height: 1112 },
  ]);
  return "final desktop 1280x800; final tablet 834x1112";
});

check("final guide cards and options match the post-tick counts", () => {
  const expectedCounts = { verified: 15, partial: 93, planned: 1, gap: 233, "dependency-blocked": 19, failed: 1, "in-progress": 0, "not-assessed": 13 };
  for (const run of finalEvidence.runs) {
    assert.equal(run.guide.cardCount, 8);
    assert.equal(run.guide.cards.reduce((sum, card) => sum + card.count, 0), 375);
    for (const state of Object.keys(expectedCounts)) {
      const card = run.guide.cards.find((candidate) => candidate.state === state);
      assert.ok(card, run.name + " card " + state);
      assert.equal(card.count, expectedCounts[state], run.name + " count " + state);
      assert.ok(card.description.length > 20, run.name + " description " + state);
    }
    for (const [state, label, count] of [
      ["planned", "Planned", 1],
      ["partial", "Partial", 93],
      ["failed", "Failed", 1],
      ["verified", "Verified", 15],
    ]) {
      assert.equal(run.guide.cards.find((card) => card.state === state).label, label);
      assert.ok(run.guide.options.some((option) => option.value === state && option.text === `${label} (${count})`));
    }
    const required = ["planned", "partial", "failed", "verified"].map((state) => run.guide.cards.find((card) => card.state === state));
    assert.equal(new Set(required.map((card) => `${card.style.background}|${card.style.border}`)).size, 4);
    assert.ok(run.guide.header.includes("Acceptance rows checked"));
    assert.ok(run.guide.header.includes("Rows assessed as verified"));
  }
  return "8 cards and 4 options x 2 viewports";
});

check("final filters show 1/93/1/15 and bind the representatives", () => {
  for (const run of finalEvidence.runs) {
    for (const [state, count] of [
      ["planned", 1],
      ["partial", 93],
      ["failed", 1],
      ["verified", 15],
    ]) {
      assert.equal(run.filters[state].count, count);
      assert.equal(run.filters[state].visible, count);
      assert.equal(run.filters[state].allMatch, true);
      assert.ok(run.filters[state].results.includes("Showing " + count + " of 375"));
    }
    const reps = run.representatives;
    assert.equal(reps.planned.id, "Q-05");
    assert.equal(reps.planned.state, "planned");
    assert.equal(reps.planned.checked, "false");
    assert.equal(reps.planned.textIncludesPlannedSlice, true);
    assert.equal(reps.planned.textIncludesNoRuleSet, true);
    assert.equal(reps.partial.id, "Q-01");
    assert.equal(reps.partial.state, "partial");
    assert.equal(reps.partial.checked, "false");
    assert.equal(reps.failed.id, "Q-13");
    assert.equal(reps.failed.state, "failed");
    assert.equal(reps.failed.checked, "false");
    assert.equal(reps.verified.id, "Q-14");
    assert.equal(reps.verified.state, "verified");
    assert.equal(reps.verified.checked, "true");
    assert.equal(reps.verified.badge, "verified");
    assert.equal(reps.verified.textIncludesFinalProof, true);
    assert.equal(reps.verified.textIncludesFourPairs, true);
    assert.equal(run.reset.visible, 375);
    assert.ok(run.reset.results.includes("Showing 375 of 375"));
    assert.equal(
      new Set(["planned", "partial", "failed", "verified"].map((state) => `${reps[state].badgeStyle.background}|${reps[state].badgeStyle.border}`)).size,
      4,
    );
  }
  return "Q-05 planned; Q-01 partial; Q-13 failed; Q-14 verified at both viewports";
});

check("final captures are four valid, correctly sized and hashed PNGs", () => {
  assert.equal(finalEvidence.screenshots.length, 4);
  const expected = [
    ["runs/final-desktop-1280x800/01-state-guide.png", 1280, 800],
    ["runs/final-desktop-1280x800/02-q14-verified.png", 1280, 800],
    ["runs/final-tablet-834x1112/01-state-guide.png", 834, 1112],
    ["runs/final-tablet-834x1112/02-q14-verified.png", 834, 1112],
  ];
  for (const [file, width, height] of expected) {
    const shot = finalEvidence.screenshots.find((candidate) => candidate.file === file);
    assert.ok(shot, file);
    assert.equal(shot.width, width);
    assert.equal(shot.height, height);
    const bytes = readFileSync(resolve(packageDir, file));
    assert.equal(bytes.length, shot.bytes);
    assert.equal(sha256(bytes), shot.sha256);
    assert.deepEqual(pngDimensions(bytes), { width, height });
  }
  return "4 final captures + 10 source captures";
});

check("final browser, tests and build logs are clean and ASCII", () => {
  assert.deepEqual(finalEvidence.browserErrors, []);
  for (const run of finalEvidence.runs) assert.deepEqual(run.browserErrors, []);
  assert.ok(finalLog.includes(finalCommit));
  assert.ok(finalLog.includes("proof(q14): verify four distinct capability states"));
  assert.ok(finalLog.includes("(clean)"));
  assert.ok(finalLog.includes("exit: 0"));
  assert.ok(finalLog.includes("[final-desktop-1280x800] final guide 8 cards; verified 15, partial 93"));
  assert.ok(finalLog.includes("[final-tablet-834x1112] final guide 8 cards; verified 15, partial 93"));
  assert.ok(finalLog.includes("Q-14 final PASS: 15 verified / 93 partial; Q-14 checked and verified at both viewports"));
  assert.ok(finalTestsLog.includes(finalCommit));
  assert.ok(finalTestsLog.includes("proof(q14): verify four distinct capability states"));
  assert.ok(finalTestsLog.includes("(clean)"));
  assert.ok(finalTestsLog.includes("INFO tests 32"));
  assert.ok(finalTestsLog.includes("INFO pass 32"));
  assert.ok(finalTestsLog.includes("INFO fail 0"));
  assert.ok(finalTestsLog.includes("exit: 0"));
  assert.ok(buildLog.includes("typecheck exit 0"));
  assert.ok(buildLog.includes("build exit 0"));
  for (const [name, text] of [
    ["final harness", finalHarness],
    ["final log", finalLog],
    ["final tests log", finalTestsLog],
    ["build log", buildLog],
    ["final evidence", JSON.stringify(finalEvidence)],
  ]) {
    assert.ok(asciiOnly(text), name + " contains non-ASCII");
  }
  return "clean proof commit; 0 browser errors; 32/32 tests; typecheck and build exit 0";
});

check("final proof record documents both phases and pending Jev review", () => {
  for (const text of [
    sourceCommit,
    finalCommit,
    "clean proof commit",
    "36/36",
    "15 verified",
    "93 partial",
    "Q-05",
    "Z-12",
    "Jev review",
    "this is not a Jev approval",
    "browser/final-state.json",
    "steps/Q-14.md",
  ]) {
    assert.ok(finalProofRecord.includes(text), "proof record must include " + text);
  }
  assert.ok(asciiOnly(finalProofRecord));
  return "source and final phases; Jev still pending";
});

const header = [
  "X-Ray Q-14 four-state visibility verifier",
  "source commit: " + sourceCommit,
  "evidence: browser/four-states.json + browser/final-state.json",
  "",
];
const footer = ["", (failures ? "FAIL " : "PASS ") + (checks.length - failures) + "/" + checks.length + " checks"];
console.log(header.concat(checks, footer).join("\n"));
process.exitCode = failures ? 1 : 0;
