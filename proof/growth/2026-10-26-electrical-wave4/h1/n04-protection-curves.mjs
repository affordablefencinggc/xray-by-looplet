import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../../..");
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const outputRoot = join(scriptDir, expectRed ? "runs-red" : "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sourcePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/protectionCheck.ts",
];
const h0Commit = "bffa7f84ee5eeb68477e02c00a4d41885030e1a6";
const integrationCommit = execFileSync("git", ["rev-parse", "31af890b"], { cwd: repoRoot, encoding: "utf8" }).trim();
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pointerLockGuard = () => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
};
const sourceReference = "SYNTHETIC TEST CURVE TABLE - not manufacturer data";
const syntheticForm = {
  voltageRuns: [],
  loads: [],
  boards: [],
  assignments: [],
  fixtureTypes: [],
  rooms: [],
  protectionCircuits: [{
    circuitId: "C-SYN-1",
    designCurrentA: { value: "10", sourceReference: "Synthetic design worksheet, revision A" },
    cableCapacityA: { value: "20", sourceReference: "Synthetic cable note, revision A" },
    prospectiveFaultKa: { value: "2", sourceReference: "Synthetic fault note, revision A" },
  }],
  protectionDevices: [{
    deviceId: "D-SYN-1",
    circuitId: "C-SYN-1",
    upstreamDeviceId: "",
    ratingA: { value: "16", sourceReference: "Synthetic device sheet, revision A" },
    breakingCapacityKa: { value: "6", sourceReference: "Synthetic device sheet, revision A" },
  }],
  earthingCircuits: [],
  electrodes: [],
  requiredBonds: [],
  recordedBonds: [],
  testRequirements: [],
  testResults: [],
  testInstruments: [],
  energyInverters: [],
  energyStrings: [],
  energyBatteries: [],
  energyChargers: [],
  identityCircuits: [],
  identityDocuments: [],
  identityReferences: [],
  containmentRoutes: [],
  containmentSegments: [],
  chargerSupplyKw: { value: "", sourceReference: "" },
  chargerSimultaneity: { value: "", sourceReference: "" },
  calculated: false,
};
const evidence = {
  schema: "xray.electrical.n04-protection-curve-revision/v1",
  mode: expectRed ? "expect-red" : "green",
  baseUrl,
  executionHost: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  source: {
    branch: git(["branch", "--show-current"]),
    testedTipCommit: git(["rev-parse", "HEAD"]),
    h0Commit,
    integrationCommit,
    redBaselineCommit: integrationCommit,
    fileStatus: git(["status", "--porcelain", "--", ...sourcePaths]),
  },
  syntheticFixture: {
    projectName: "Synthetic Protection Curves",
    circuitId: "C-SYN-1",
    deviceId: "D-SYN-1",
    tableId: "SYNTHETIC-CURVES",
    initialRevision: "A",
    changedRevision: "B",
    sourceReference,
    noCustomerData: true,
  },
  runs: [],
  browserErrors: [],
};

function recordCheck(run, id, details = {}) {
  run.checks.push({ id, pass: true, ...details });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Protection Curves");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Protection Curves") throw Error("Synthetic project was not saved.");
    const formKey = "xray.industry-drafts.v1:" + job.id;
    const library = {
      format: "xray.industry-drafts/1",
      projectId: job.id,
      revision: 1,
      drafts: { electrical: { revision: 1, form } },
    };
    localStorage.setItem(formKey, JSON.stringify(library));
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "electrical", open: true }));
    return { projectId: job.id, formKey };
  }, syntheticForm);
}

async function openElectrical(page) {
  const workflow = page.getByLabel("Main workflow");
  const estimateButton = workflow.getByRole("button", { name: "Estimate", exact: true });
  if (await page.locator('form[data-electrical-worksheet="true"]').count() === 0) await estimateButton.click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) {
    await workbench.locator(":scope > summary").click();
  }
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "electrical") await chooser.selectOption("electrical");
  const form = workbench.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function waitForSaved(page) {
  await page.waitForFunction(() =>
    document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved",
  undefined, { timeout: 60000 });
}

async function capture(page, run, spec, fileName, label) {
  const path = join(outputRoot, spec.name, fileName);
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
  run.screenshots.push({
    file: (expectRed ? "runs-red/" : "runs/") + spec.name + "/" + fileName,
    label,
    bytes: bytes.length,
    sha256: sha256(bytes),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    viewport: spec,
  });
}

async function runViewport(spec, browser) {
  const outputDir = join(outputRoot, spec.name);
  mkdirSync(outputDir, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(pointerLockGuard);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(spec.name + ": console: " + message.text());
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(spec.name + ": page: " + error.message));
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  const seeded = await seedSyntheticProject(page);
  let form = await openElectrical(page);
  await waitForSaved(page);
  const protection = () => form.locator('fieldset:has(> legend:text-is("Protection"))');
  await protection().waitFor();
  const calculate = async () => {
    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const section = form.locator('[data-electrical-section="protection"]');
    await section.waitFor();
    return section;
  };
  const noOverflow = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, "document width does not overflow at " + spec.name);
    recordCheck(run, "no-document-horizontal-overflow", { viewport: spec, overflow });
  };

  if (expectRed) {
    const baselineResult = await calculate();
    assert.equal(await protection().getByRole("button", { name: "Add supplied curve table", exact: true }).count(), 0);
    assert.equal(await baselineResult.locator("[data-electrical-protection-curve-revision]").count(), 0);
    assert.match(await baselineResult.innerText(), /This compares your figures with each other/);
    recordCheck(run, "baseline-has-no-curve-table-editor-or-result-revision");
    await baselineResult.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "baseline-protection-no-revision.png", "Pre-H0 result has no curve table input or revision label.");
    await waitForSaved(page);
    const savedBeforeReload = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(savedBeforeReload.protectionCircuits[0].circuitId, "C-SYN-1");
    assert.equal(savedBeforeReload.protectionDevices[0].deviceId, "D-SYN-1");
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical(page);
    assert.equal(await form.getByLabel("Circuit", { exact: true }).first().inputValue(), "C-SYN-1");
    assert.equal(await form.getByLabel("Device", { exact: true }).first().inputValue(), "D-SYN-1");
    const afterReload = await calculate();
    assert.equal(await afterReload.locator("[data-electrical-protection-curve-revision]").count(), 0);
    recordCheck(run, "baseline-circuit-and-device-survive-reload");
    await noOverflow();
    await context.close();
    return run;
  }

  assert.equal(await protection().getByRole("button", { name: "Add supplied curve table", exact: true }).count(), 1);
  await protection().getByRole("button", { name: "Add supplied curve table", exact: true }).click();
  const editor = protection().locator("[data-protection-curve-table-editor]");
  await editor.getByLabel("Curve table id", { exact: true }).fill("SYNTHETIC-CURVES");
  await editor.getByLabel("Curve table revision", { exact: true }).fill("A");
  await editor.getByLabel("Curve table source reference", { exact: true }).fill(sourceReference);
  await editor.getByLabel("Curve for device", { exact: true }).fill("D-SYN-1");
  await editor.getByLabel("Fault current (kA)", { exact: true }).fill("2");
  await editor.getByLabel("Fault current source reference", { exact: true }).fill("Synthetic curve point, row 1");
  await editor.getByLabel("Trip time (ms)", { exact: true }).fill("100");
  await editor.getByLabel("Trip time source reference", { exact: true }).fill("Synthetic curve point, row 1");

  let result = await calculate();
  let revisionText = result.locator("[data-electrical-protection-curve-revision]");
  await revisionText.waitFor();
  let text = await revisionText.innerText();
  assert.match(text, /Recorded curve table SYNTHETIC-CURVES, revision A/);
  assert.match(text, /1 devices, 1 sourced points/);
  assert.match(text, /SYNTHETIC TEST CURVE TABLE - not manufacturer data/);
  assert.match(text, /curves are recorded only; their coordination is not calculated/);
  await waitForSaved(page);
  let saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.equal(saved.protectionCurveLastUsed.tableId, "SYNTHETIC-CURVES");
  assert.equal(saved.protectionCurveLastUsed.revision, "A");
  assert.equal(saved.protectionCurveTable.deviceCurves[0].points[0].faultCurrentKa.sourceReference, "Synthetic curve point, row 1");
  recordCheck(run, "calculation-names-supplied-table-revision-and-source", {
    tableId: "SYNTHETIC-CURVES",
    revision: "A",
    deviceCount: 1,
    sourcedPointCount: 1,
  });
  await revisionText.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "revision-a-calculated.png", "Calculated result identifies the supplied synthetic table and revision A.");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  form = await openElectrical(page);
  await waitForSaved(page);
  const reloadedEditor = protection().locator("[data-protection-curve-table-editor]");
  assert.equal(await reloadedEditor.getByLabel("Curve table revision", { exact: true }).inputValue(), "A");
  const persisted = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.equal(persisted.protectionCurveLastUsed.revision, "A");
  result = await calculate();
  revisionText = result.locator("[data-electrical-protection-curve-revision]");
  assert.match(await revisionText.innerText(), /Recorded curve table SYNTHETIC-CURVES, revision A/);
  assert.equal(await form.locator("[data-electrical-protection-curve-stale]").count(), 0);
  recordCheck(run, "table-and-used-revision-survive-page-reload", { tableRevision: "A", lastUsedRevision: "A" });

  await reloadedEditor.getByLabel("Curve table revision", { exact: true }).fill("B");
  const stale = form.locator("[data-electrical-protection-curve-stale]");
  await stale.waitFor();
  const staleText = await stale.innerText();
  assert.match(staleText, /Last used table SYNTHETIC-CURVES, revision A/);
  assert.match(staleText, /current table SYNTHETIC-CURVES, revision B/);
  await waitForSaved(page);
  saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.equal(saved.protectionCurveLastUsed.revision, "A");
  assert.equal(saved.protectionCurveTable.revision, "B");
  recordCheck(run, "revision-change-is-flagged-stale-until-recalculation", {
    lastUsedRevision: "A",
    currentRevision: "B",
  });
  await stale.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "revision-b-stale.png", "Editing the table revision flags the last result as stale.");

  result = await calculate();
  revisionText = result.locator("[data-electrical-protection-curve-revision]");
  assert.match(await revisionText.innerText(), /Recorded curve table SYNTHETIC-CURVES, revision B/);
  assert.equal(await form.locator("[data-electrical-protection-curve-stale]").count(), 0);
  await waitForSaved(page);
  saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.equal(saved.protectionCurveLastUsed.revision, "B");
  recordCheck(run, "recalculation-attaches-current-revision-and-clears-stale-flag", { revision: "B" });
  await revisionText.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "revision-b-recalculated.png", "Recalculation records revision B and removes the stale notice.");
  await noOverflow();
  await context.close();
  return run;
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await runViewport(spec, browser);
} finally {
  await browser.close();
}
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = expectRed ? "EXPECTED RED: baseline has no revision-bound curve records" : "PASS";
evidence.finishedAt = new Date().toISOString();
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(scriptDir, expectRed ? "red-harness.json" : "green-harness.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
console.log(JSON.stringify({
  result: evidence.result,
  mode: evidence.mode,
  branch: evidence.source.branch,
  testedTipCommit: evidence.source.testedTipCommit,
  h0Commit: evidence.source.h0Commit,
  redBaselineCommit: evidence.source.redBaselineCommit,
  executionHost: evidence.executionHost,
  viewports: evidence.runs.map((run) => ({
    name: run.viewport.name,
    checks: run.checks.length,
    screenshots: run.screenshots.length,
  })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));