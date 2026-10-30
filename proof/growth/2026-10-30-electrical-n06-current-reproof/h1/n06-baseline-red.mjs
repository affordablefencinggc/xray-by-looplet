import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../../..");
const packageRoot = resolve(scriptDir, "..");
const baseline = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8145/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const multiViewScript = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "phone-390x844", width: 390, height: 844 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sourcePaths = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/earthingCheck.ts",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
];
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pointerLockGuard = () => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
};
const formSeed = {
  voltageRuns: [], loads: [], boards: [], assignments: [], fixtureTypes: [], rooms: [],
  protectionCircuits: [], protectionDevices: [], protectionCurveTable: null, protectionCurveLastUsed: null,
  protectionFaultAssumptionSet: null, protectionFaultAssumptionLastUsed: null,
  earthingCircuits: [{
    circuitId: "C-SYN-1", conductorId: "CPC-SYN-1",
    protectiveConductorMm2: { value: "2.5", sourceReference: "SYNTHETIC TEST CABLE NOTE, revision A" },
    requiredMinimumMm2: { value: "2.5", sourceReference: "SYNTHETIC TEST CRITERIA, revision A" },
  }],
  electrodes: [],
  earthingTestPoints: [{
    testPointId: "TP-SYN-1", location: "Synthetic main earth bar", conductorId: "CPC-SYN-1",
    expectedValue: { value: "0.4", sourceReference: "SYNTHETIC TEST DOCUMENT, page 2, criterion TP-1" }, unit: "ohm",
  }],
  requiredBonds: [], recordedBonds: [], testRequirements: [], testResults: [], testInstruments: [],
  energyInverters: [], energyStrings: [], energyBatteries: [], energyChargers: [],
  identityCircuits: [], identityDocuments: [], identityReferences: [], containmentRoutes: [], containmentSegments: [],
  chargerSupplyKw: { value: "", sourceReference: "" }, chargerSimultaneity: { value: "", sourceReference: "" },
  calculated: false,
};
const evidence = {
  schema: "xray.electrical.n06-current-baseline-red/v1",
  mode: "expected-red",
  baseUrl,
  node: process.version,
  source: {
    branch: git(["branch", "--show-current"]),
    testedBranchHead: git(["rev-parse", "HEAD"]),
    runtimeSourceCommit: baseline,
    fileStatus: git(["status", "--porcelain", "--", ...sourcePaths]),
  },
  syntheticFixture: { projectName: "Synthetic Earthing Criteria Links", circuitId: "C-SYN-1", conductorId: "CPC-SYN-1", testPointId: "TP-SYN-1", expectedValue: "0.4 ohm", noCustomerData: true, noMeasurementRecorded: true },
  runs: [],
  multiViewAudit: [],
  browserErrors: [],
  failedResponses: [],
  requestFailures: [],
  expectedCancellations: [],
};

async function capture(page, run, spec, fileName, label, folder = "expected-red") {
  const path = join(scriptDir, folder, spec.name, fileName);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
  run.screenshots.push({ file: `h1/${folder}/${spec.name}/${fileName}`, label, bytes: bytes.length, sha256: sha256(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), viewport: spec });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill(formSeed.projectName ?? "Synthetic Earthing Criteria Links");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Earthing Criteria Links") throw Error("Synthetic project was not saved.");
    const formKey = "xray.industry-drafts.v1:" + job.id;
    localStorage.setItem(formKey, JSON.stringify({ format: "xray.industry-drafts/1", projectId: job.id, revision: 1, drafts: { electrical: { revision: 1, form } } }));
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "electrical", open: true }));
    return { projectId: job.id, formKey };
  }, formSeed);
}

async function openElectrical(page) {
  const workflow = page.getByLabel("Main workflow");
  const estimate = workflow.getByRole("button", { name: "Estimate", exact: true });
  if (await page.locator('form[data-electrical-worksheet="true"]').count() === 0) await estimate.click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await workbench.locator(":scope > summary").click();
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "electrical") await chooser.selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function waitForSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", undefined, { timeout: 60000 });
}

async function runMva(page, run, spec, formKey) {
  if (spec.name !== "desktop-1280x800") return;
  const before = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)])));
  await page.addScriptTag({ path: multiViewScript });
  for (const device of ["phone", "tablet"]) {
    await page.evaluate((kind) => window.__mva[kind](), device);
    const dimensions = device === "phone" ? { width: 390, height: 844 } : { width: 820, height: 1180 };
    await page.waitForFunction(({ width, height }) => {
      const frame = document.querySelector("#__multi_view_audit iframe");
      const doc = frame?.contentDocument;
      return Boolean((doc?.querySelector('[data-workspace-access="read-only"]') || doc?.querySelector('[data-hydration-status="ready"]'))
        && frame.contentWindow.innerWidth === width && frame.contentWindow.innerHeight === height);
    }, dimensions, { timeout: 60000 });
    const view = await page.evaluate(() => {
      const frame = document.querySelector("#__multi_view_audit iframe");
      const doc = frame.contentDocument;
      return { width: frame.contentWindow.innerWidth, height: frame.contentWindow.innerHeight, scrollWidth: doc.documentElement.scrollWidth,
        access: doc.querySelector("[data-workspace-access]")?.getAttribute("data-workspace-access") ?? null,
        hydrated: Boolean(doc.querySelector('[data-hydration-status="ready"]')), title: document.querySelector("#__multi_view_audit span")?.textContent ?? "" };
    });
    assert.deepEqual({ width: view.width, height: view.height }, dimensions);
    assert.ok(view.scrollWidth <= view.width, `${device} MVA document overflow`);
    assert.ok(view.access === "read-only" || view.hydrated, `${device} MVA frame did not render a page state`);
    const fileName = `desktop-with-${device}-frame.png`;
    await capture(page, run, spec, fileName, `Desktop 1280x800 with the same page in the MVA ${device} frame; access ${view.access ?? "hydrated"}.`, "mva/expected-red");
    evidence.multiViewAudit.push({ device, frameViewport: dimensions, desktopViewport: spec, scrollWidth: view.scrollWidth, access: view.access, hydrated: view.hydrated, screenshot: `h1/mva/expected-red/${spec.name}/${fileName}` });
  }
  const after = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)])));
  assert.equal(after, before, "look-only MVA frame must not change app localStorage");
  await page.evaluate(() => window.__mva.close());
  run.checks.push({ id: "mva-device-frames-inspected-without-project-storage-change", pass: true, localStorageUnchanged: true, formKey });
}

async function runViewport(spec, browser) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await context.addInitScript(pointerLockGuard);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push(`${spec.name}: console: ${message.text()}`); });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${spec.name}: page: ${error.message}`));
  page.on("requestfailed", (request) => {
    const item = { viewport: spec.name, method: request.method(), url: request.url(), error: request.failure()?.errorText ?? "unknown" };
    if (item.error === "net::ERR_ABORTED" && item.method === "GET" && /\/api\/pricing-research(?:\?|$)/.test(item.url)) evidence.expectedCancellations.push(item);
    else evidence.requestFailures.push(item);
  });
  page.on("response", (response) => { if (response.status() >= 400) evidence.failedResponses.push({ viewport: spec.name, url: response.url(), status: response.status() }); });
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
  const seeded = await seedSyntheticProject(page);
  const form = await openElectrical(page);
  await waitForSaved(page);
  const earthing = form.locator('fieldset:has(> legend:text-is("Earthing and bonding"))');
  await earthing.waitFor();
  assert.equal(await earthing.getByRole("button", { name: "Add design criteria document", exact: true }).count(), 0);
  assert.equal(await earthing.getByLabel("Criteria document for conductor minimum", { exact: true }).count(), 0);
  assert.equal(await earthing.getByLabel("Criteria document for expected value", { exact: true }).count(), 0);
  assert.ok(await earthing.getByRole("button", { name: "Add test point", exact: true }).count());
  run.checks.push({ id: "integration-lacks-design-criteria-document-record-editor-and-target-links", pass: true });
  await earthing.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "baseline-earthing-source-fields-no-document-links.png", "Integration shows supplied conductor and expected test-point fields but no design criteria document record or target links.");
  await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
  const result = form.locator('[data-electrical-section="earthing"]');
  await result.waitFor();
  assert.equal(await result.locator("[data-electrical-earthing-criteria-links]").count(), 0);
  assert.equal(await result.locator("[data-electrical-earthing-criteria-documents]").count(), 0);
  assert.doesNotMatch(await result.innerText(), /criteria document SYNTH-DESIGN-1/i);
  run.checks.push({ id: "integration-calculation-has-no-document-link-or-review-reference-output", pass: true });
  await waitForSaved(page);
  await result.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "baseline-earthing-result-without-document-reference-output.png", "Integration result has no document identity or reported-review link output because this baseline cannot link criteria documents.");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  run.checks.push({ id: "baseline-page-has-no-document-horizontal-overflow", pass: true });
  await runMva(page, run, spec, seeded.formKey);
  await context.close();
  return run;
}

mkdirSync(join(scriptDir, "expected-red"), { recursive: true });
assert.equal(evidence.source.branch, "feature/electrical-n06-current-reproof");
assert.equal(evidence.source.runtimeSourceCommit, baseline);
assert.ok(evidence.source.fileStatus, "source-switched baseline files must be visible in git status");
const browser = await chromium.launch({ headless: true });
try { for (const spec of viewports) await runViewport(spec, browser); }
finally { await browser.close(); }
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
assert.equal(evidence.failedResponses.length, 0, `failed responses: ${JSON.stringify(evidence.failedResponses)}`);
assert.equal(evidence.requestFailures.length, 0, `request failures: ${JSON.stringify(evidence.requestFailures)}`);
evidence.result = "EXPECTED RED: current integration has no criteria-document links";
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(scriptDir, "expected-red", "results.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
console.log(JSON.stringify({ result: evidence.result, branch: evidence.source.branch, testedBranchHead: evidence.source.testedBranchHead, runtimeSourceCommit: baseline,
  runs: evidence.runs.map((run) => ({ viewport: run.viewport.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  multiViewAudit: evidence.multiViewAudit.map(({ device, frameViewport, access, hydrated }) => ({ device, frameViewport, access, hydrated })),
  captures: evidence.screenshots.length, browserErrors: evidence.browserErrors.length, failedResponses: evidence.failedResponses.length, requestFailures: evidence.requestFailures.length }, null, 2));
