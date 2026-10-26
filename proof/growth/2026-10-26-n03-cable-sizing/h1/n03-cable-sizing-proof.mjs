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
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8107/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const outputRoot = join(scriptDir, expectRed ? "runs-red" : "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; }
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pointerLockGuard = () => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
};
const syntheticForm = {
  voltageRuns: [{
    circuitId: "LIGHT-1",
    nominalVoltageV: { value: "230", sourceReference: "Synthetic supply note, revision A" },
    loadCurrentA: { value: "10", sourceReference: "Synthetic current note, revision A" },
    routeLengthM: { value: "18", sourceReference: "Synthetic route note, revision A" },
    cableMvPerAmpM: { value: "3", sourceReference: "Synthetic cable data, revision A" },
    maxDropPercent: { value: "4", sourceReference: "Synthetic project limit, revision A" },
    powerFactor: { value: "", sourceReference: "" },
  }],
  loads: [
    { circuitId: "LIGHT-1", boardId: "DB-1", phase: "L1", connectedKw: { value: "2.5", sourceReference: "Synthetic load schedule, row 1" }, diversityFactor: { value: "0.7", sourceReference: "Synthetic demand note, row 1" } },
    { circuitId: "PUMP-1", boardId: "DB-1", phase: "L2", connectedKw: { value: "1.2", sourceReference: "Synthetic load schedule, row 2" }, diversityFactor: { value: "", sourceReference: "" } },
  ],
  boards: [
    { boardId: "DB-1", totalWays: "6", sourceReference: "Synthetic board schedule, row 1", phaseBalanceThreshold: { value: "", sourceReference: "" }, feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: { value: "", sourceReference: "" }, incomingSubmainDropV: { value: "", sourceReference: "" } },
  ],
  assignments: [
    { boardId: "DB-1", circuitId: "LIGHT-1", wayNumber: "1", phase: "L1", deviceId: "CB-SYN-1", equipmentRatingA: { value: "16", sourceReference: "Synthetic equipment list, revision A" }, equipmentRevision: "SYNTH-A", sourceReference: "Synthetic way schedule, row 1" },
    { boardId: "DB-1", circuitId: "PUMP-1", wayNumber: "2", phase: "L2", deviceId: "", equipmentRatingA: { value: "", sourceReference: "" }, equipmentRevision: "", sourceReference: "Synthetic way schedule, row 2" },
  ],
  fixtureTypes: [], rooms: [], protectionCircuits: [], protectionDevices: [], earthingCircuits: [], electrodes: [],
  requiredBonds: [], recordedBonds: [], testRequirements: [], testResults: [], testInstruments: [],
  energyInverters: [], energyStrings: [], energyBatteries: [], energyChargers: [],
  identityCircuits: [
    { circuitId: "LIGHT-1", boardId: "DB-1", description: "Synthetic light", sourceReference: "Synthetic circuit list, row 1" },
    { circuitId: "PUMP-1", boardId: "DB-1", description: "Synthetic pump", sourceReference: "Synthetic circuit list, row 2" },
  ],
  identityDocuments: [], identityReferences: [], containmentRoutes: [], containmentSegments: [],
  chargerSupplyKw: { value: "", sourceReference: "" },
  chargerSimultaneity: { value: "", sourceReference: "" },
  calculated: false,
};
const synthetic = "SYNTHETIC TEST TABLE - not a standard";
const header = "size_mm2,installation_method,capacity_a,mv_per_a_m,source,edition";
const csv = [
  header,
  "1,SIM-ROUTE,20,5," + synthetic + "," + synthetic,
  "2,SIM-ROUTE,30,2," + synthetic + "," + synthetic,
  "4,SIM-ROUTE,45,1," + synthetic + "," + synthetic,
].join("\n");

const evidence = {
  schema: "xray.electrical.n03-cable-sizing/v1",
  mode: expectRed ? "expect-red" : "green",
  baseUrl,
  executionHost: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  source: {
    branch: git(["branch", "--show-current"]),
    h0Commit: git(["rev-parse", "cdd461b931d7d165180d313a08c98ac1aaaadb42"]),
    h0CodeCommits: ["20276449866fc12eb78fd88dfe368eae5e3f78e7", "725c4aa44f649f7417331d5fc9504675f0202589", "cdd461b931d7d165180d313a08c98ac1aaaadb42"],
    redBaselineCommit: git(["rev-parse", "c65a5bcfd8963b149d6ae6c01cefc981be0dd226"]),
    testedTipCommit: git(["rev-parse", "HEAD"]),
    redBaselinePaths: ["src/studio/industries/electrical/ElectricalDraftPanel.tsx", "src/studio/industries/electrical/electricalForm.ts", "src/studio/industries/industryDrafts.css"],
  },
  fixture: "Synthetic electrical project and " + synthetic + "; no customer drawing or project data.",
  runs: [],
  browserErrors: [],
};

function recordCheck(run, id, details) {
  run.checks.push({ id, pass: true, ...details });
}
function saveScreenshot(run, spec, name, bytes) {
  run.screenshots.push({ file: spec.name + "/" + name, bytes: bytes.length, sha256: sha256(bytes) });
}

async function seedSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Cable Sizing");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")].some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Cable Sizing") throw Error("Synthetic project was not saved.");
    const formKey = "xray.industry-drafts.v1:" + job.id;
    const library = { format: "xray.industry-drafts/1", projectId: job.id, revision: 1, drafts: { electrical: { revision: 1, form } } };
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
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await workbench.locator(":scope > summary").click();
  const chooser = workbench.getByLabel("Industry worksheet", { exact: true });
  if (await chooser.inputValue() !== "electrical") await chooser.selectOption("electrical");
  const form = workbench.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function waitForSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", undefined, { timeout: 60000 });
}

async function screenshotResultBelowHeader(page, locator, path) {
  const box = await locator.evaluate((element) => {
    element.scrollIntoView({ block: "start", inline: "nearest" });
    let scroller = null;
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (parent.scrollHeight > parent.clientHeight + 1 && /(auto|scroll)/.test(style.overflowY)) {
        scroller = parent;
        break;
      }
    }
    if (!scroller) scroller = document.scrollingElement;
    const targetTop = 240;
    const currentTop = element.getBoundingClientRect().top;
    if (currentTop < targetTop && scroller) scroller.scrollTop += currentTop - targetTop;
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  });
  const viewport = page.viewportSize();
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const width = Math.max(1, Math.min(viewport.width - x, Math.ceil(box.width)));
  const height = Math.max(1, Math.min(viewport.height - y, Math.ceil(box.height)));
  return page.screenshot({ path, clip: { x, y, width, height }, animations: "disabled" });
}
async function runViewport(spec) {
  const dir = join(outputRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  await context.addInitScript(pointerLockGuard);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push(spec.name + ": console: " + message.text()); });
  page.on("pageerror", (error) => evidence.browserErrors.push(spec.name + ": page: " + error.message));
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    const seeded = await seedSyntheticProject(page);
    const form = await openElectrical(page);
    await waitForSaved(page);
    const persisted = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    const cableSection = form.locator("[data-electrical-cable-sizing]");
    const table = form.locator("[data-electrical-circuit-entry-table]");
    const wrap = form.locator("[data-electrical-circuit-entry-wrap]");
    const layout = await wrap.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      tableWidth: element.querySelector("table")?.getBoundingClientRect().width ?? 0,
      scrollNoteDisplay: getComputedStyle(document.querySelector("[data-electrical-circuit-entry-scroll-note]")).display,
    }));

    if (expectRed) {
      assert.equal(await cableSection.count(), 0, "baseline has no N-03 cable sizing section");
      assert.ok(layout.scrollWidth > layout.clientWidth, "baseline circuit-entry table overflows horizontally");
      assert.notEqual(layout.scrollNoteDisplay, "none", "baseline explains its horizontal scroll");
      await table.scrollIntoViewIfNeeded();
      const bytes = await page.screenshot({ path: join(dir, "baseline-cable-missing-wide-table.png"), fullPage: false, animations: "disabled" });
      saveScreenshot(run, spec, "baseline-cable-missing-wide-table.png", bytes);
      recordCheck(run, "baseline-n03-section-missing", { tableOverflow: layout.scrollWidth - layout.clientWidth, tableWidth: layout.tableWidth });
      recordCheck(run, "baseline-d-circuit-table-needs-horizontal-scroll", { wrapperWidth: layout.clientWidth, tableScrollWidth: layout.scrollWidth });
      return run;
    }

    assert.equal(await cableSection.count(), 1, "the new table-based sizing section is present");
    const expectedOverflow = spec.width < 1200;
    assert.equal(layout.scrollWidth > layout.clientWidth, expectedOverflow, "circuit table behavior matches the desktop/tablet layout rule");
    assert.equal(layout.scrollNoteDisplay !== "none", expectedOverflow, "scroll note appears only when the table needs sideways access");
    if (spec.width >= 1200) {
      const controlWidths = await table.locator("tbody tr[data-electrical-circuit-entry-row] input, tbody tr[data-electrical-circuit-entry-row] select").evaluateAll((items) => items.map((item) => item.getBoundingClientRect().width));
      assert.ok(controlWidths.every((width) => width >= 55), "desktop circuit controls retain readable widths");
      recordCheck(run, "desktop-circuit-controls-have-readable-widths", { minimumControlWidth: Math.min(...controlWidths) });
    }
    await table.scrollIntoViewIfNeeded();
    const tableBytes = await page.screenshot({ path: join(dir, "circuit-entry-layout.png"), fullPage: false, animations: "disabled" });
    saveScreenshot(run, spec, "circuit-entry-layout.png", tableBytes);
    recordCheck(run, "desktop-table-fits-or-tablet-can-scroll", { wrapperWidth: layout.clientWidth, tableScrollWidth: layout.scrollWidth, tableWidth: layout.tableWidth, scrollNoteDisplay: layout.scrollNoteDisplay });

    assert.equal(persisted.cableSizing, undefined, "the fixture is an older saved file without N-03 state");
    assert.equal(await cableSection.locator("[data-cable-sizing-table]").count(), 0, "the older saved file opens with no imported table");
    assert.equal(await cableSection.getByLabel("Design current (A)", { exact: true }).inputValue(), "", "the new sizing input opens empty");
    recordCheck(run, "old-saved-file-opens-with-empty-cable-table", { legacyStateAbsent: true, newInputEmpty: true });

    const section = cableSection;
    const importer = section.locator("[data-cable-sizing-import]");
    const csvInput = importer.locator("textarea");
    await csvInput.fill(csv);
    await importer.getByRole("button", { name: "Import or replace cable table", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-cable-sizing-import-status="imported"]'));
    assert.match(await section.locator("[data-cable-sizing-table]").innerText(), /Loaded 3 table rows/);
    await section.locator("select").first().selectOption("SIM-ROUTE");

    await section.getByLabel("Design current (A)", { exact: true }).fill("19");
    await section.getByLabel("Design current (A) source text", { exact: true }).fill("Synthetic current worksheet, revision A");
    await section.getByLabel("Route length (m)", { exact: true }).fill("30");
    await section.getByLabel("Route length (m) source text", { exact: true }).fill("Synthetic route note, revision A");
    await section.getByLabel("Supply voltage (V)", { exact: true }).fill("230");
    await section.getByLabel("Supply voltage (V) source text", { exact: true }).fill("Synthetic supply note, revision A");
    await section.locator("select").nth(1).selectOption("3");
    await section.getByLabel("Number of phases source text", { exact: true }).fill("Synthetic phase note, revision A");
    await section.getByLabel("Allowed voltage drop (%)", { exact: true }).fill("0.3");
    await section.getByLabel("Allowed voltage drop (%) source text", { exact: true }).fill("Synthetic allowed-drop note, revision A");
    await section.getByLabel("Installation derating factor", { exact: true }).fill("0.75");
    await section.getByLabel("Installation derating factor source text", { exact: true }).fill("Synthetic installation note, revision A");
    await section.getByRole("button", { name: "Calculate cable sizing from supplied table", exact: true }).click();
    const result = section.locator("[data-electrical-cable-sizing-result]");
    await result.waitFor();
    let resultText = await result.innerText();
    assert.match(resultText, /reproduces a calculation made with the table you supplied/);
    assert.match(resultText, /Selected table row/);
    assert.match(resultText, /4 mm2/);
    assert.match(resultText, /33.75 A/);
    assert.match(resultText, /14.75 A/);
    assert.match(resultText, /0.57 V/);
    assert.match(resultText, /0.247826/);
    assert.match(resultText, /SYNTHETIC TEST TABLE - not a standard/);
    assert.match(resultText, /Phase count 3 is recorded; no extra phase multiplier/);
    await waitForSaved(page);
    let saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form.cableSizing, seeded.formKey);
    assert.equal(saved.csvText, csv);
    assert.equal(saved.fileName, "pasted CSV 1");
    assert.equal(saved.calculationRequested, true);
    recordCheck(run, "selects-smallest-row-passing-capacity-and-drop-with-sources", {
      sizeMm2: 4, deratedCapacityA: 33.75, currentMarginA: 14.75, dropV: 0.57, dropPercent: 0.24782608695652175,
      phaseCount: "3", sourceAndEditionVisible: true,
    });

    const resultBytes = await screenshotResultBelowHeader(page, result, join(dir, "selected-cable-result.png"));
    saveScreenshot(run, spec, "selected-cable-result.png", resultBytes);

    const invalidCsv = header + ",unknown_column\n1,SIM-ROUTE,20,5," + synthetic + "," + synthetic + ",x";
    await csvInput.fill(invalidCsv);
    await importer.getByRole("button", { name: "Import or replace cable table", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-cable-sizing-import-status="refused"]'));
    saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form.cableSizing, seeded.formKey);
    assert.equal(saved.csvText, csv, "invalid replacement leaves the prior imported table unchanged");
    recordCheck(run, "invalid-import-is-refused-without-replacing-current-table", { previousRowsPreserved: 3 });

    await csvInput.fill(csv);
    await importer.getByRole("button", { name: "Import or replace cable table", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-cable-sizing-import-status="imported"]'));
    assert.match(await section.locator("[data-cable-sizing-table]").innerText(), /Loaded 3 table rows/);
    await section.getByRole("button", { name: "Calculate cable sizing from supplied table", exact: true }).click();
    await result.waitFor();
    assert.match(await result.innerText(), /4 mm2/);
    await waitForSaved(page);
    saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form.cableSizing, seeded.formKey);
    assert.equal(saved.csvText, csv);
    assert.equal(saved.calculationRequested, true);
    recordCheck(run, "valid-reimport-replaces-table-without-duplicating-rows", { rowsAfterFirstImport: 3, rowsAfterSecondImport: 3 });

    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    const reloadedForm = await openElectrical(page);
    const reloadedSection = reloadedForm.locator("[data-electrical-cable-sizing]");
    await reloadedSection.waitFor();
    await waitForSaved(page);
    const reloaded = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form.cableSizing, seeded.formKey);
    assert.equal(reloaded.csvText, csv);
    assert.equal(reloaded.fileName, "pasted CSV 1");
    assert.equal(reloaded.installationMethod, "SIM-ROUTE");
    assert.equal(reloaded.calculationRequested, true);
    assert.match(await reloadedSection.locator("[data-electrical-cable-sizing-result]").innerText(), /4 mm2/);
    recordCheck(run, "import-and-selection-survive-page-reload", { rows: 3, selectedSizeMm2: 4, savedFileName: reloaded.fileName });

    await reloadedSection.getByLabel("Design current (A)", { exact: true }).fill("35");
    await reloadedSection.getByLabel("Design current (A) source text", { exact: true }).fill("Synthetic current worksheet, revision A");
    await reloadedSection.getByLabel("Allowed voltage drop (%)", { exact: true }).fill("0.3");
    await reloadedSection.getByLabel("Installation derating factor", { exact: true }).fill("1");
    await reloadedSection.getByRole("button", { name: "Calculate cable sizing from supplied table", exact: true }).click();
    const noMatch = reloadedSection.locator("[data-electrical-cable-sizing-result]");
    await noMatch.waitFor();
    const noMatchText = await noMatch.innerText();
    assert.match(noMatchText, /no cable in your table satisfies both/);
    assert.match(noMatchText, /Nearest row on the current comparison/);
    assert.match(noMatchText, /Nearest row on the voltage-drop comparison/);
    const candidates = reloadedSection.locator("[data-cable-sizing-candidate]");
    assert.equal(await candidates.count(), 2);
    assert.match(await candidates.nth(0).innerText(), /2 mm2/);
    assert.match(await candidates.nth(1).innerText(), /4 mm2/);
    await waitForSaved(page);
    recordCheck(run, "no-match-shows-independent-nearest-current-and-drop-rows", { nearestCurrentSizeMm2: 2, nearestDropSizeMm2: 4 });
    const noMatchBytes = await screenshotResultBelowHeader(page, noMatch, join(dir, "nearest-rows-no-match.png"));
    saveScreenshot(run, spec, "nearest-rows-no-match.png", noMatchBytes);

    if (evidence.browserErrors.some((error) => error.startsWith(spec.name + ":"))) throw Error("Browser errors were recorded for " + spec.name + ".");
  } finally {
    await browser.close();
  }
  return run;
}

for (const spec of viewports) await runViewport(spec);
if (evidence.browserErrors.length > 0) throw Error("Browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(scriptDir, expectRed ? "red-harness.json" : "green-harness.json"), JSON.stringify(evidence, null, 2) + "\n", "ascii");
console.log(JSON.stringify({
  result: evidence.result,
  mode: evidence.mode,
  branch: evidence.source.branch,
  h0Commit: evidence.source.h0Commit,
  redBaselineCommit: evidence.source.redBaselineCommit,
  executionHost: evidence.executionHost,
  viewports: evidence.runs.map((run) => ({ name: run.viewport.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
