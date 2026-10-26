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
const outputRoot = join(scriptDir, expectRed ? "n06-runs-red" : "n06-runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sourcePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const h0Commit = "d35bd627";
const baselineCommit = "198abcdcdaa09f7985a1f502aa8c700ee03e15df";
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

const syntheticForm = {
  voltageRuns: [],
  loads: [],
  boards: [],
  assignments: [],
  fixtureTypes: [],
  rooms: [],
  protectionCircuits: [],
  protectionDevices: [],
  protectionCurveTable: null,
  protectionCurveLastUsed: null,
  earthingCircuits: [{
    circuitId: "C-SYN-1",
    ...(expectRed ? {} : { conductorId: "CPC-SYN-1" }),
    protectiveConductorMm2: { value: "2.5", sourceReference: "Synthetic cable note, revision A" },
    requiredMinimumMm2: { value: "2.5", sourceReference: "Synthetic criteria note, revision A" },
  }],
  electrodes: [],
  ...expectRed ? {} : { earthingTestPoints: [] },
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
  schema: "xray.electrical.n06-earthing-test-points/v1",
  mode: expectRed ? "expect-red" : "green",
  baseUrl,
  executionHost: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  source: {
    branch: git(["branch", "--show-current"]),
    testedTipCommit: git(["rev-parse", "HEAD"]),
    h0Commit,
    redBaselineCommit: baselineCommit,
    fileStatus: git(["status", "--porcelain", "--", ...sourcePaths]),
  },
  syntheticFixture: {
    projectName: "Synthetic Earthing Criteria",
    circuitId: "C-SYN-1",
    conductorId: expectRed ? null : "CPC-SYN-1",
    testPointId: expectRed ? null : "TP-SYN-1",
    location: expectRed ? null : "Synthetic main earth bar",
    expectedValue: expectRed ? null : 0,
    unit: expectRed ? null : "ohm",
    sourceReference: "Synthetic criteria note, revision A - not an approved design",
    noCustomerData: true,
    noMeasurementRecorded: true,
  },
  runs: [],
  browserErrors: [],
};

function recordCheck(run, id, details = {}) {
  run.checks.push({ id, pass: true, ...details });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Earthing Criteria");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Earthing Criteria") throw Error("Synthetic project was not saved.");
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
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function waitForSaved(page) {
  await page.waitForFunction(() =>
    document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved",
    undefined, { timeout: 60000 },
  );
}

async function capture(page, run, spec, fileName, label) {
  const path = join(outputRoot, spec.name, fileName);
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
  run.screenshots.push({
    file: (expectRed ? "n06-runs-red/" : "n06-runs/") + spec.name + "/" + fileName,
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
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await context.addInitScript(pointerLockGuard);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`${spec.name}: console: ${message.text()}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${spec.name}: page: ${error.message}`));
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  const seeded = await seedSyntheticProject(page);
  let form = await openElectrical(page);
  await waitForSaved(page);
  const earthing = () => form.locator('fieldset:has(> legend:text-is("Earthing and bonding"))');
  await earthing().waitFor();
  const calculate = async () => {
    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const section = form.locator('[data-electrical-section="earthing"]');
    await section.waitFor();
    return section;
  };
  const noOverflow = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `document width does not overflow at ${spec.name}`);
    recordCheck(run, "no-document-horizontal-overflow", { viewport: spec, overflow });
  };

  if (expectRed) {
    const baselineResult = await calculate();
    assert.equal(await earthing().getByRole("button", { name: "Add test point", exact: true }).count(), 0);
    assert.equal(await baselineResult.locator("[data-electrical-earthing-test-points]").count(), 0);
    recordCheck(run, "baseline-has-no-test-point-editor-or-result-record");
    await baselineResult.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "baseline-no-test-point-record.png", "Baseline has an earthing comparison but no test-point editor or linked criteria record.");
    await waitForSaved(page);
    const savedBeforeReload = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(savedBeforeReload.earthingCircuits[0].circuitId, "C-SYN-1");
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical(page);
    assert.equal(await earthing().getByLabel("Circuit", { exact: true }).first().inputValue(), "C-SYN-1");
    const afterReload = await calculate();
    assert.equal(await afterReload.locator("[data-electrical-earthing-test-points]").count(), 0);
    recordCheck(run, "baseline-earthing-row-survives-reload");
    await noOverflow();
    await context.close();
    return run;
  }

  assert.equal(await earthing().getByRole("button", { name: "Add test point", exact: true }).count(), 1);
  await earthing().getByLabel("Conductor id", { exact: true }).first().fill("CPC-SYN-1");
  await earthing().getByRole("button", { name: "Add test point", exact: true }).click();
  const point = () => earthing().locator('fieldset:has(> legend:text-is("Test point 1"))');
  await point().getByLabel("Test point id", { exact: true }).fill("TP-SYN-1");
  await point().getByLabel("Location", { exact: true }).fill("Synthetic main earth bar");
  await point().getByLabel("Linked conductor", { exact: true }).selectOption("CPC-SYN-1");
  await point().getByLabel("Expected value", { exact: true }).fill("0");
  await point().getByLabel("Expected value source reference", { exact: true }).fill("Synthetic criteria note, revision A - not an approved design");
  await point().getByLabel("Expected value unit", { exact: true }).fill("ohm");
  await waitForSaved(page);
  await point().evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "test-point-editor.png", "Editor records the test-point id, location, linked conductor and sourced expected value.");

  let result = await calculate();
  const entries = result.locator("[data-electrical-earthing-test-points]");
  await entries.waitFor();
  let text = await entries.innerText();
  assert.match(text, /Recorded test-point criteria \(1\)/);
  assert.match(text, /TP-SYN-1 at Synthetic main earth bar: linked conductor CPC-SYN-1; expected 0 ohm/);
  assert.match(text, /Synthetic criteria note, revision A - not an approved design/);
  assert.match(await result.innerText(), /no measured result is recorded or judged/);
  await waitForSaved(page);
  let saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.equal(saved.earthingCircuits[0].conductorId, "CPC-SYN-1");
  assert.equal(saved.earthingTestPoints[0].testPointId, "TP-SYN-1");
  assert.equal(saved.earthingTestPoints[0].expectedValue.value, "0");
  assert.equal(saved.earthingTestPoints[0].expectedValue.sourceReference, "Synthetic criteria note, revision A - not an approved design");
  recordCheck(run, "calculation-records-test-point-and-sourced-expected-value", { testPointId: "TP-SYN-1", conductorId: "CPC-SYN-1", expectedValue: "0 ohm" });
  await entries.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "linked-test-point-criteria.png", "Result records the synthetic test-point id, location, linked conductor and sourced expected value; no measurement is judged.");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  form = await openElectrical(page);
  await waitForSaved(page);
  const reloadedPoint = () => earthing().locator('fieldset:has(> legend:text-is("Test point 1"))');
  assert.equal(await earthing().getByLabel("Conductor id", { exact: true }).first().inputValue(), "CPC-SYN-1");
  assert.equal(await reloadedPoint().getByLabel("Test point id", { exact: true }).inputValue(), "TP-SYN-1");
  assert.equal(await reloadedPoint().getByLabel("Linked conductor", { exact: true }).inputValue(), "CPC-SYN-1");
  result = await calculate();
  assert.match(await result.locator("[data-electrical-earthing-test-points]").innerText(), /TP-SYN-1 at Synthetic main earth bar/);
  recordCheck(run, "conductor-link-and-sourced-point-survive-page-reload", { conductorId: "CPC-SYN-1", testPointId: "TP-SYN-1" });
  await result.locator("[data-electrical-earthing-test-points]").evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "test-point-after-reload.png", "Reload keeps the conductor id, linked test point and supplied criteria.");

  await earthing().getByLabel("Conductor id", { exact: true }).first().fill("CPC-RENAMED");
  result = await calculate();
  const linkIssue = result.getByText("Test point TP-SYN-1 links conductor CPC-SYN-1, which is not in the conductor list.", { exact: true });
  await linkIssue.waitFor();
  recordCheck(run, "test-point-with-missing-conductor-link-is-reported");
  await linkIssue.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "unresolved-conductor-link.png", "Changing the conductor id leaves the test point visibly unresolved.");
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
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
evidence.result = expectRed ? "EXPECTED RED: baseline has no conductor-linked test-point criteria" : "PASS";
evidence.finishedAt = new Date().toISOString();
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(scriptDir, expectRed ? "n06-red-harness.json" : "n06-green-harness.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
console.log(JSON.stringify({
  result: evidence.result,
  mode: evidence.mode,
  branch: evidence.source.branch,
  testedTipCommit: evidence.source.testedTipCommit,
  h0Commit: evidence.source.h0Commit,
  redBaselineCommit: evidence.source.redBaselineCommit,
  executionHost: evidence.executionHost,
  viewports: evidence.runs.map((run) => ({ name: run.viewport.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
