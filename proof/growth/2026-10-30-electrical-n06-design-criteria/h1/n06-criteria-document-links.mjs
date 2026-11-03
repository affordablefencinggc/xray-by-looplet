import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../../..");
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8114/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const outputRoot = scriptDir;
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
const h0Commit = "3c9e49a93";
const multiViewScript = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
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
  earthingCriteriaDocuments: [],
  earthingCircuits: [{
    circuitId: "C-SYN-1",
    conductorId: "CPC-SYN-1",
    criteriaDocumentId: "",
    protectiveConductorMm2: { value: "2.5", sourceReference: "SYNTHETIC TEST CABLE NOTE, revision A" },
    requiredMinimumMm2: { value: "2.5", sourceReference: "SYNTHETIC TEST CRITERIA, revision A" },
  }],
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
  schema: "xray.electrical.n06-criteria-document-links/v1",
  mode: expectRed ? "expected-red" : "green",
  baseUrl,
  executionHost: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  source: {
    branch: git(["branch", "--show-current"]),
    testedTipCommit: git(["rev-parse", "HEAD"]),
    h0Commit,
    fileStatus: git(["status", "--porcelain", "--", ...sourcePaths]),
  },
  syntheticFixture: {
    projectName: "Synthetic Earthing Criteria Links",
    documentId: "SYNTH-DESIGN-1",
    documentRevision: "A",
    circuitId: "C-SYN-1",
    conductorId: "CPC-SYN-1",
    testPointId: "TP-SYN-1",
    location: "Synthetic main earth bar",
    expectedValue: "0.4 ohm",
    criteriaDocumentSource: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard",
    reviewStatus: expectRed ? "not-reviewed" : "user-reported reviewed",
    reviewerReference: "SYNTHETIC-REVIEWER-1",
    reviewedOn: "2026-10-30",
    noCustomerData: true,
    noMeasurementRecorded: true,
  },
  runs: [],
  browserErrors: [],
  failedResponses: [],
  requestFailures: [],
  expectedCancellations: [],
  expectedLocalAuth404s: [],
  multiViewAudit: [],
};

function recordCheck(run, id, details = {}) {
  run.checks.push({ id, pass: true, ...details });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Earthing Criteria Links");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Earthing Criteria Links") throw Error("Synthetic project was not saved.");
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
  if (!(await workbench.evaluate((element) => element.hasAttribute("open"))))
    await workbench.locator(":scope > summary").click();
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

async function capture(page, run, spec, fileName, label, folder = expectRed ? "expected-red" : "green") {
  const path = join(outputRoot, folder, spec.name, fileName);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
  run.screenshots.push({
    file: `h1/${folder}/${spec.name}/${fileName}`,
    label,
    bytes: bytes.length,
    sha256: sha256(bytes),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    viewport: spec,
  });
}

async function fillCriteriaDocument(page, earthing, reviewStatus) {
  await earthing.getByRole("button", { name: "Add design criteria document", exact: true }).click();
  const document = () => earthing.locator('fieldset:has(> legend:text-is("Design criteria document 1"))');
  await document().getByLabel("Document id", { exact: true }).fill("SYNTH-DESIGN-1");
  await document().getByLabel("Document title", { exact: true }).fill("Synthetic earthing criteria");
  await document().getByLabel("Revision", { exact: true }).fill("A");
  await document().getByLabel("Page, section or source reference", { exact: true }).fill("SYNTHETIC TEST DOCUMENT, page 2 - not a standard");
  await document().getByLabel("Reported review status", { exact: true }).selectOption(reviewStatus);
  if (reviewStatus === "reviewed") {
    await document().getByLabel("Reviewer reference", { exact: true }).fill("SYNTHETIC-REVIEWER-1");
    await document().getByLabel("Review date (YYYY-MM-DD)", { exact: true }).fill("2026-10-30");
  }
  await waitForSaved(page);
  return document;
}

async function addTestPoint(page, earthing) {
  await earthing.getByRole("button", { name: "Add test point", exact: true }).click();
  const point = () => earthing.locator('fieldset:has(> legend:text-is("Test point 1"))');
  await point().getByLabel("Test point id", { exact: true }).fill("TP-SYN-1");
  await point().getByLabel("Location", { exact: true }).fill("Synthetic main earth bar");
  await point().getByLabel("Linked conductor", { exact: true }).selectOption("CPC-SYN-1");
  await point().getByLabel("Criteria document for expected value", { exact: true }).selectOption("SYNTH-DESIGN-1");
  await point().getByLabel("Expected value", { exact: true }).fill("0.4");
  await point().getByLabel("Expected value source reference", { exact: true }).fill("SYNTHETIC TEST DOCUMENT, page 2, criterion TP-1");
  await point().getByLabel("Expected value unit", { exact: true }).fill("ohm");
  await waitForSaved(page);
  return point;
}

async function runMultiViewAudit(page, run, spec, formKey) {
  if (spec.name !== "desktop-1280x800") return;
  const savedBefore = await page.evaluate(() => JSON.stringify(
    Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]),
  ));
  // The production single-window lock would make this read-only MVA iframe show only the lock notice.
  // Scope a distinct Web Lock name to the iframe so it can render the same stored synthetic workspace;
  // no inputs are touched during the audit and the complete localStorage snapshot must remain identical.
  await page.addInitScript(() => {
    if (window === window.top || !navigator.locks) return;
    const locks = navigator.locks;
    const request = locks.request.bind(locks);
    Object.defineProperty(locks, "request", {
      configurable: true,
      value: (name, ...args) => request(
        name === "xray:editing-workspace:v1" ? `${name}:mva-read-only-proof` : name,
        ...args,
      ),
    });
    const blockedWrites = [];
    Object.defineProperty(window, "__mvaBlockedStorageWrites", { configurable: false, value: blockedWrites });
    for (const method of ["setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[method];
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: function (...args) {
          if (this === window.localStorage) {
            blockedWrites.push({ method, key: method === "clear" ? null : String(args[0] ?? "") });
            return;
          }
          return original.apply(this, args);
        },
      });
    }
  });
  await page.addScriptTag({ path: multiViewScript });
  for (const device of ["phone", "tablet"]) {
    await page.evaluate((kind) => window.__mva[kind](), device);
    const dimensions = device === "phone" ? { width: 390, height: 844 } : { width: 820, height: 1180 };
    await page.waitForFunction(({ width, height }) => {
      const frame = document.querySelector("#__multi_view_audit iframe");
      return Boolean(frame?.contentDocument?.querySelector('[data-hydration-status="ready"]')
        && frame.contentWindow.innerWidth === width
        && frame.contentWindow.innerHeight === height);
    }, dimensions, { timeout: 60000 });
    const view = await page.evaluate(() => {
      const frame = document.querySelector("#__multi_view_audit iframe");
      const target = frame.contentDocument.querySelector('select[aria-label="Reported review status"]');
      target?.scrollIntoView({ block: "center", inline: "nearest" });
      return {
        width: frame.contentWindow.innerWidth,
        height: frame.contentWindow.innerHeight,
        scrollWidth: frame.contentDocument.documentElement.scrollWidth,
        reviewStatus: target?.value ?? null,
        conductorDocument: frame.contentDocument.querySelector('select[aria-label="Criteria document for conductor minimum"]')?.value ?? null,
        testPointDocument: frame.contentDocument.querySelector('select[aria-label="Criteria document for expected value"]')?.value ?? null,
        blockedStorageWrites: frame.contentWindow.__mvaBlockedStorageWrites?.map(({ method, key }) => ({ method, key })) ?? null,
        title: document.querySelector("#__multi_view_audit span")?.textContent ?? "",
      };
    });
    assert.equal(view.width, dimensions.width);
    assert.equal(view.height, dimensions.height);
    assert.ok(view.scrollWidth <= view.width, `${device} MVA document overflow`);
    assert.match(view.title, new RegExp(device === "phone" ? "Phone" : "Tablet"));
    assert.equal(view.reviewStatus, expectRed ? "not-reviewed" : "reviewed");
    assert.equal(view.conductorDocument, "SYNTH-DESIGN-1");
    assert.equal(view.testPointDocument, "SYNTH-DESIGN-1");
    assert.ok(Array.isArray(view.blockedStorageWrites), "MVA frame has a read-only localStorage guard");
    assert.ok(view.blockedStorageWrites.every(({ key }) => key !== formKey && key !== "xray:fencing-job:v2" && key !== "xray:recovery-journal/v1"), "MVA frame attempted to write project data");
    const fileName = `desktop-with-${device}-frame.png`;
    const state = expectRed ? "expected-red" : "green";
    const folder = `mva/${state}`;
    await capture(page, run, spec, fileName, `Desktop 1280x800 with the same page visible in the MVA ${device} frame; review status ${view.reviewStatus}.`, folder);
    evidence.multiViewAudit.push({ device, state, frameViewport: dimensions, desktopViewport: spec, scrollWidth: view.scrollWidth, reviewStatus: view.reviewStatus, blockedStorageWrites: view.blockedStorageWrites, screenshot: `h1/${folder}/${spec.name}/${fileName}` });
  }
  const savedAfter = await page.evaluate(() => JSON.stringify(
    Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]),
  ));
  assert.equal(savedAfter, savedBefore, "look-only multi-view audit must not change any localStorage bytes");
  await page.evaluate(() => window.__mva.close());
  recordCheck(run, "multi-view-audit-phone-and-tablet-frames-inspected-with-no-saved-form-change");
}

async function runViewport(spec, browser) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await context.addInitScript(pointerLockGuard);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`${spec.name}: console: ${message.text()}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${spec.name}: page: ${error.message}`));
  page.on("requestfailed", (request) => {
    const failure = { viewport: spec.name, method: request.method(), url: request.url(), error: request.failure()?.errorText ?? "unknown" };
    if (failure.error === "net::ERR_ABORTED" && failure.method === "GET" && /\/api\/pricing-research(?:\?|$)/.test(failure.url)) {
      evidence.expectedCancellations.push({ ...failure, reason: "best-effort page request cancelled during explicit reload or frame teardown" });
    } else {
      evidence.requestFailures.push(failure);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      const failure = { viewport: spec.name, url: response.url(), status: response.status() };
      evidence.failedResponses.push(failure);
      if (/auth|session/i.test(response.url()) && response.status() === 404) evidence.expectedLocalAuth404s.push(failure);
    }
  });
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
  const document = await fillCriteriaDocument(page, earthing(), expectRed ? "not-reviewed" : "reviewed");
  await earthing().getByLabel("Criteria document for conductor minimum", { exact: true }).selectOption("SYNTH-DESIGN-1");
  const point = await addTestPoint(page, earthing());
  await document().evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));

  if (expectRed) {
    await capture(page, run, spec, "unreviewed-criteria-document-editor.png", "The synthetic criteria document is explicitly marked not reviewed.");
    const result = await calculate();
    const conductorIssue = result.getByText("Design criteria document SYNTH-DESIGN-1 linked to conductor minimum for circuit C-SYN-1 is not marked as reviewed by you. Update its review status or choose another document.", { exact: true });
    const pointIssue = result.getByText("Design criteria document SYNTH-DESIGN-1 linked to test point TP-SYN-1 is not marked as reviewed by you. Update its review status or choose another document.", { exact: true });
    await conductorIssue.waitFor();
    await pointIssue.waitFor();
    assert.match(await result.innerText(), /Review these supplied figures or criteria links/);
    recordCheck(run, "unreviewed-document-is-refused-for-conductor-and-test-point", { issues: 2, documentId: "SYNTH-DESIGN-1" });
    await result.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "unreviewed-document-links-reported.png", "Both criteria links report that the supplied document is not marked reviewed.");
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(saved.earthingCriteriaDocuments[0].reviewStatus, "not-reviewed");
    assert.equal(saved.earthingCircuits[0].criteriaDocumentId, "SYNTH-DESIGN-1");
    assert.equal(saved.earthingTestPoints[0].criteriaDocumentId, "SYNTH-DESIGN-1");
    recordCheck(run, "unreviewed-status-and-links-are-saved-as-entered");
  } else {
    await capture(page, run, spec, "criteria-document-user-review-fields.png", "Document id, title, revision, source, user-reported review status, reviewer reference and date are editable.");
    await point().evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "conductor-and-test-point-document-links.png", "The conductor minimum and test-point expected value each select the supplied document id.");
    let result = await calculate();
    assert.match(await result.innerText(), /each criteria link points to a document you report as reviewed/);
    assert.match(await result.locator("[data-electrical-earthing-criteria-links]").innerText(), /Conductor minimum for circuit C-SYN-1 \(CPC-SYN-1\): SYNTH-DESIGN-1, revision A/);
    assert.match(await result.locator("[data-electrical-earthing-criteria-links]").innerText(), /Test point TP-SYN-1 on conductor CPC-SYN-1: SYNTH-DESIGN-1, revision A/);
    assert.match(await result.locator("[data-electrical-earthing-criteria-documents]").innerText(), /review status reported reviewed; reviewer reference SYNTHETIC-REVIEWER-1; date 2026-10-30/);
    assert.match(await result.innerText(), /X-Ray does not read the linked documents or verify reviewer identity/);
    recordCheck(run, "reviewed-link-result-names-document-id-revision-source-and-user-reported-status", { documentId: "SYNTH-DESIGN-1", revision: "A" });
    await waitForSaved(page);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(saved.earthingCriteriaDocuments[0].reviewStatus, "reviewed");
    assert.equal(saved.earthingCriteriaDocuments[0].sourceReference, "SYNTHETIC TEST DOCUMENT, page 2 - not a standard");
    assert.equal(saved.earthingCircuits[0].criteriaDocumentId, "SYNTH-DESIGN-1");
    assert.equal(saved.earthingTestPoints[0].criteriaDocumentId, "SYNTH-DESIGN-1");
    assert.equal(saved.earthingTestPoints[0].expectedValue.value, "0.4");
    recordCheck(run, "document-metadata-and-both-links-persist-in-electrical-draft");
    await capture(page, run, spec, "linked-reviewed-criteria-result.png", "Green draft shows user-reported reviewed criteria links and the document identity.");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical(page);
    await waitForSaved(page);
    assert.equal(await earthing().getByLabel("Criteria document for conductor minimum", { exact: true }).inputValue(), "SYNTH-DESIGN-1");
    const reloadedDocument = earthing().locator('fieldset:has(> legend:text-is("Design criteria document 1"))');
    assert.equal(await reloadedDocument.getByLabel("Reported review status", { exact: true }).inputValue(), "reviewed");
    const reloadedPoint = earthing().locator('fieldset:has(> legend:text-is("Test point 1"))');
    assert.equal(await reloadedPoint.getByLabel("Criteria document for expected value", { exact: true }).inputValue(), "SYNTH-DESIGN-1");
    result = await calculate();
    assert.match(await result.locator("[data-electrical-earthing-criteria-links]").innerText(), /SYNTH-DESIGN-1, revision A/);
    recordCheck(run, "document-review-metadata-and-links-survive-page-reload");
    await result.locator("[data-electrical-earthing-criteria-links]").evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    await capture(page, run, spec, "criteria-links-after-reload.png", "Reload restores the user-reported review metadata and both criteria links.");
  }

  await noOverflow();
  await runMultiViewAudit(page, run, spec, seeded.formKey);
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
assert.equal(evidence.failedResponses.length, 0, `failed responses: ${JSON.stringify(evidence.failedResponses)}`);
assert.equal(evidence.requestFailures.length, 0, `request failures: ${JSON.stringify(evidence.requestFailures)}`);
assert.equal(evidence.expectedLocalAuth404s.length, 0, `local auth 404s: ${JSON.stringify(evidence.expectedLocalAuth404s)}`);
evidence.result = expectRed ? "EXPECTED RED: supplied criteria document is not marked reviewed" : "PASS";
evidence.finishedAt = new Date().toISOString();
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(outputRoot, expectRed ? "expected-red" : "green", "results.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
console.log(JSON.stringify({
  result: evidence.result,
  mode: evidence.mode,
  branch: evidence.source.branch,
  testedTipCommit: evidence.source.testedTipCommit,
  h0Commit: evidence.source.h0Commit,
  executionHost: evidence.executionHost,
  viewports: evidence.runs.map((run) => ({ name: run.viewport.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  multiViewAudit: evidence.multiViewAudit.map(({ device, state, frameViewport, scrollWidth, reviewStatus, blockedStorageWrites }) => ({ device, state, frameViewport, scrollWidth, reviewStatus, blockedStorageWrites: blockedStorageWrites?.length ?? null, blockedStorageWriteKeys: blockedStorageWrites?.map(({ key }) => key) ?? null })),
  browserErrors: evidence.browserErrors.length,
  failedResponses: evidence.failedResponses.length,
  requestFailures: evidence.requestFailures.length,
  expectedCancellations: evidence.expectedCancellations.length,
}, null, 2));
