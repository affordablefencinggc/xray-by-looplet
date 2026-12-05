import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const outputRoot = join(scriptDir, "n05", "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sourcePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/lightingCheck.ts",
];
const h0Commit = "3ca2f0fb2a4a098cd772455b2f6fc1d09d76c8fb";
const baselineCommit = "0494c560cca7dcff9f3f2480dd2a5228873955c1";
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
  fixtureTypes: [{
    fixtureTypeId: "LED-SYN-1",
    luminousFluxLm: { value: "4000", sourceReference: "Synthetic fixture reference case, revision A" },
  }],
  rooms: [{
    roomId: "Room-SYN-1",
    areaM2: { value: "20", sourceReference: "Synthetic room schedule" },
    targetLux: { value: "300", sourceReference: "Synthetic design brief" },
    fixtureTypeId: "LED-SYN-1",
    fixtureCount: "4",
    utilisationFactor: { value: "0.6", sourceReference: "Synthetic calculation basis" },
    maintenanceFactor: { value: "0.8", sourceReference: "Synthetic calculation basis" },
  }],
  protectionCircuits: [],
  protectionDevices: [],
  protectionCurveTable: null,
  protectionCurveLastUsed: null,
  earthingCircuits: [],
  electrodes: [],
  earthingTestPoints: [],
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
  schema: "xray.electrical.n05-fixture-table/v1",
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
    projectName: "Synthetic Lighting Reference",
    tableId: "SYNTHETIC-LIGHTING",
    revision: "A",
    tableSource: "Synthetic fixture reference case - not approved photometry",
    fixtureTypeId: "LED-SYN-1",
    luminousFluxLm: 4000,
    roomId: "Room-SYN-1",
    roomAreaM2: 20,
    fixtureCount: 4,
    utilisationFactor: 0.6,
    maintenanceFactor: 0.8,
    targetLux: 300,
    expectedAverageLux: 384,
    noCustomerData: true,
    noMeasurementRecorded: true,
    noApprovedPhotometry: true,
  },
  runs: [],
  browserErrors: [],
  failedResponses: [],
};

function recordCheck(run, id, details = {}) {
  run.checks.push({ id, pass: true, ...details });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Lighting Reference");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Lighting Reference") throw Error("Synthetic project was not saved.");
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
    file: (expectRed ? "n05-runs-red/" : "n05-runs/") + spec.name + "/" + fileName,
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
    if (message.type() === "error") evidence.browserErrors.push(spec.name + ": console: " + message.text());
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(spec.name + ": page: " + error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) evidence.failedResponses.push({ viewport: spec.name, status: response.status(), url: response.url() });
  });
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  const seeded = await seedSyntheticProject(page);
  let form = await openElectrical(page);
  await waitForSaved(page);
  const lighting = () => form.locator('fieldset:has(> legend:text-is("Lighting"))');
  await lighting().waitFor();
  const calculate = async () => {
    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const section = form.locator('[data-electrical-section="lighting"]');
    await section.waitFor();
    return section;
  };
  const noOverflow = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false);
    recordCheck(run, "no-document-horizontal-overflow", { viewport: spec, overflow });
  };

  if (expectRed) {
    let result = await calculate();
    const row = result.locator("tbody tr").first();
    await row.waitFor();
    assert.match(await row.innerText(), /Room-SYN-1\s+384\s+300\s+Yes/);
    assert.equal(await result.locator("[data-electrical-lighting-fixture-table]").count(), 0);
    assert.equal(await lighting().getByRole("button", { name: "Add supplied fixture table", exact: true }).count(), 0);
    recordCheck(run, "baseline-calculates-average-with-no-fixture-table-identity", { averageLux: 384, targetLux: 300 });
    await result.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "baseline-average-without-table-reference.png", "The baseline shows a 384 lux average against 300 lux but has no fixture table identity or revision.");

    await waitForSaved(page);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(saved.fixtureTypes[0].fixtureTypeId, "LED-SYN-1");
    assert.equal(saved.rooms[0].roomId, "Room-SYN-1");
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical(page);
    result = await calculate();
    assert.match(await result.locator("[data-electrical-lighting-room-row]").first().innerText(), /Room-SYN-1[\s\S]*384[\s\S]*300[\s\S]*Yes/);
    assert.equal(await result.locator("[data-electrical-lighting-fixture-table]").count(), 0);
    recordCheck(run, "baseline-average-inputs-survive-page-reload");
    await noOverflow();
    await context.close();
    return run;
  }

  assert.equal(await lighting().getByRole("button", { name: "Add supplied fixture table", exact: true }).count(), 1);
  await lighting().getByRole("button", { name: "Add supplied fixture table", exact: true }).click();
  await lighting().getByLabel("Table id", { exact: true }).fill("SYNTHETIC-LIGHTING");
  await lighting().getByLabel("Table revision", { exact: true }).fill("A");
  await lighting().getByLabel("Table source", { exact: true }).fill("Synthetic fixture reference case - not approved photometry");
  await waitForSaved(page);
  assert.equal(await lighting().getByLabel("Table id", { exact: true }).inputValue(), "SYNTHETIC-LIGHTING");
  await page.evaluate(() => { const element = [...document.querySelectorAll("input")].find((input) => input.value === "SYNTHETIC-LIGHTING"); if (!element) throw Error("The fixture table id input disappeared before the editor capture."); element.scrollIntoView({ block: "center", inline: "nearest" }); });
  await capture(page, run, spec, "fixture-table-identity-editor.png", "The supplied table editor records its id, revision and source.");

  let result = await calculate();
  const table = result.locator("[data-electrical-lighting-fixture-table]");
  await table.waitFor();
  const tableText = await table.innerText();
  assert.match(tableText, /SYNTHETIC-LIGHTING, revision A \(1 fixture types; source: Synthetic fixture reference case - not approved photometry\)/);
  assert.match(tableText, /does not take or calibrate a measurement|no measured illuminance or reference case was checked/i);
  assert.match(await result.locator("[data-electrical-lighting-room-row]").first().innerText(), /Room-SYN-1[\s\S]*384[\s\S]*300[\s\S]*Yes/);
  await waitForSaved(page);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
  assert.deepEqual(saved.fixtureTable, {
    tableId: "SYNTHETIC-LIGHTING",
    revision: "A",
    sourceReference: "Synthetic fixture reference case - not approved photometry",
  });
  recordCheck(run, "calculation-names-source-table-and-preserves-synthetic-average", { tableId: "SYNTHETIC-LIGHTING", revision: "A", averageLux: 384 });
  await result.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "linked-average-lux-result.png", "The result names the supplied table revision and source, shows 384 lux, and states the measurement and reference limits.");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  form = await openElectrical(page);
  await waitForSaved(page);
  const reloadedLighting = () => form.locator('fieldset:has(> legend:text-is("Lighting"))');
  assert.equal(await reloadedLighting().getByLabel("Table id", { exact: true }).inputValue(), "SYNTHETIC-LIGHTING");
  assert.equal(await reloadedLighting().getByLabel("Table revision", { exact: true }).inputValue(), "A");
  assert.equal(await reloadedLighting().getByLabel("Table source", { exact: true }).inputValue(), "Synthetic fixture reference case - not approved photometry");
  result = await calculate();
  assert.match(await result.locator("[data-electrical-lighting-fixture-table]").innerText(), /SYNTHETIC-LIGHTING, revision A/);
  assert.match(await result.locator("[data-electrical-lighting-room-row]").first().innerText(), /Room-SYN-1[\s\S]*384[\s\S]*300[\s\S]*Yes/);
  recordCheck(run, "fixture-table-identity-and-average-survive-page-reload", { tableId: "SYNTHETIC-LIGHTING", revision: "A" });
  await result.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "linked-table-after-reload.png", "Reload preserves the supplied fixture table identity and the same average result.");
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
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | ") + "; HTTP failures: " + JSON.stringify(evidence.failedResponses));
assert.equal(evidence.failedResponses.length, 0, "HTTP failures: " + JSON.stringify(evidence.failedResponses));
evidence.result = expectRed ? "EXPECTED RED: baseline calculates the average but carries no fixture table identity" : "PASS";
evidence.finishedAt = new Date().toISOString();
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(scriptDir, "n05", "n05-live.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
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