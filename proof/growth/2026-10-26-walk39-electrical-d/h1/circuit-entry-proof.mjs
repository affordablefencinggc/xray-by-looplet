import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(scriptDir);
const repoRoot = resolve(scriptDir, "../../../..");
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8107/";
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
const outputRoot = join(scriptDir, expectRed ? "runs-red" : "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pointerLockGuard = () => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
};
const syntheticForm = {
  voltageRuns: [{
    circuitId: "LIGHT-1",
    nominalVoltageV: { value: "230", sourceReference: "synthetic supply note" },
    loadCurrentA: { value: "10", sourceReference: "synthetic current note" },
    routeLengthM: { value: "18", sourceReference: "synthetic route note" },
    cableMvPerAmpM: { value: "3", sourceReference: "synthetic cable data" },
    maxDropPercent: { value: "4", sourceReference: "synthetic project limit" },
    powerFactor: { value: "", sourceReference: "" },
  }],
  loads: [
    { circuitId: "LIGHT-1", boardId: "DB-1", phase: "L1", connectedKw: { value: "2.5", sourceReference: "synthetic load schedule, row 1" }, diversityFactor: { value: "0.7", sourceReference: "synthetic demand note, row 1" } },
    { circuitId: "PUMP-1", boardId: "DB-1", phase: "L2", connectedKw: { value: "1.2", sourceReference: "synthetic load schedule, row 2" }, diversityFactor: { value: "", sourceReference: "" } },
  ],
  boards: [
    { boardId: "DB-1", totalWays: "6", sourceReference: "synthetic board schedule, row 1", phaseBalanceThreshold: { value: "", sourceReference: "" }, feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: { value: "", sourceReference: "" }, incomingSubmainDropV: { value: "", sourceReference: "" } },
    { boardId: "DB-2", totalWays: "6", sourceReference: "synthetic board schedule, row 2", phaseBalanceThreshold: { value: "", sourceReference: "" }, feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: { value: "", sourceReference: "" }, incomingSubmainDropV: { value: "", sourceReference: "" } },
  ],
  assignments: [
    { boardId: "DB-1", circuitId: "LIGHT-1", wayNumber: "1", phase: "L1", deviceId: "CB-SYN-1", equipmentRatingA: { value: "16", sourceReference: "synthetic equipment list" }, equipmentRevision: "SYNTH-A", sourceReference: "synthetic way schedule, row 1" },
    { boardId: "DB-1", circuitId: "PUMP-1", wayNumber: "2", phase: "L2", deviceId: "", equipmentRatingA: { value: "", sourceReference: "" }, equipmentRevision: "", sourceReference: "synthetic way schedule, row 2" },
  ],
  fixtureTypes: [], rooms: [], protectionCircuits: [], protectionDevices: [], earthingCircuits: [], electrodes: [],
  requiredBonds: [], recordedBonds: [], testRequirements: [], testResults: [], testInstruments: [],
  energyInverters: [], energyStrings: [], energyBatteries: [], energyChargers: [],
  identityCircuits: [
    { circuitId: "LIGHT-1", boardId: "DB-1", description: "Synthetic light", sourceReference: "synthetic circuit list, row 1" },
    { circuitId: "PUMP-1", boardId: "DB-1", description: "Synthetic pump", sourceReference: "synthetic circuit list, row 2" },
  ],
  identityDocuments: [], identityReferences: [], containmentRoutes: [], containmentSegments: [],
  chargerSupplyKw: { value: "", sourceReference: "" }, chargerSimultaneity: { value: "", sourceReference: "" }, calculated: false,
};

const evidence = {
  schema: "xray.walk39.electrical-circuit-entry/v1",
  mode: expectRed ? "expect-red" : "green",
  baseUrl,
  executionHost: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]) },
  fixture: "Synthetic DB-1/DB-2 with LIGHT-1 and PUMP-1. No customer project or drawing data.",
  runs: [],
  browserErrors: [],
};

async function createSyntheticProject(page) {
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Synthetic Circuit Entry");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")].some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  return page.evaluate((form) => {
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    if (!job?.id || job.name !== "Synthetic Circuit Entry") throw Error("Synthetic project was not saved.");
    const key = "xray.industry-drafts.v1:" + job.id;
    const library = { format: "xray.industry-drafts/1", projectId: job.id, revision: 1, drafts: { electrical: { revision: 1, form } } };
    localStorage.setItem(key, JSON.stringify(library));
    localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "electrical", open: true }));
    window.__walk39DProjectId = job.id;
    window.__walk39DLegacyForm = form;
    return { projectId: job.id, formKey: key, before: JSON.stringify(form) };
  }, syntheticForm);
}

async function openElectrical(page) {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await workbench.locator(":scope > summary").click();
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = workbench.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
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
    const seeded = await createSyntheticProject(page);
    const form = await openElectrical(page);
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");
    const table = form.locator("[data-electrical-circuit-entry-table]");
    const tableCount = await table.count();
    if (expectRed) {
      assert.equal(tableCount, 0, "the baseline has no one-row-per-circuit entry table");
      const legacy = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
      assert.deepEqual(legacy.loads, syntheticForm.loads);
      assert.deepEqual(legacy.assignments, syntheticForm.assignments);
      assert.deepEqual(legacy.voltageRuns, syntheticForm.voltageRuns);
      const bytes = await page.screenshot({ path: join(dir, "baseline-no-entry-table.png"), fullPage: false, animations: "disabled" });
      run.screenshots.push({ file: spec.name + "/baseline-no-entry-table.png", bytes: bytes.length, sha256: sha256(bytes) });
      run.checks.push({ id: "baseline-lacks-single-entry-table", pass: true, preservedLegacyLoads: legacy.loads.length, preservedLegacyWays: legacy.assignments.length, preservedLegacyVoltageRuns: legacy.voltageRuns.length });
      await context.close();
      await browser.close();
      return;
    }

    assert.equal(tableCount, 1, "the electrical worksheet shows one circuit-entry table");
    const rows = table.locator("tbody tr[data-electrical-circuit-entry-row]");
    assert.equal(await rows.count(), 2, "two legacy circuits appear once each across their source sections");
    const light = table.locator('tr[data-electrical-circuit-entry-row][data-circuit-key="LIGHT-1"]');
    assert.equal(await light.locator('[data-circuit-entry-field="board"]').inputValue(), "DB-1");
    assert.equal(await light.locator('[data-circuit-entry-field="kw"]').inputValue(), "2.5");
    assert.equal(await light.locator('[data-circuit-entry-field="load-source"]').inputValue(), "synthetic load schedule, row 1");
    assert.equal(await light.locator('[data-circuit-entry-field="way"]').inputValue(), "1");
    assert.equal(await light.locator('[data-circuit-entry-field="phase"]').inputValue(), "L1");
    assert.match(await form.locator("[data-electrical-circuit-entry-scroll-note]").innerText(), /scroll sideways/i);
    run.checks.push({ id: "legacy-records-derive-to-one-row-and-require-sideways-note", pass: true, rows: await rows.count() });

    const storedBefore = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.deepEqual(storedBefore.loads, syntheticForm.loads, "opening a legacy draft does not rewrite its load records");
    assert.deepEqual(storedBefore.assignments, syntheticForm.assignments, "opening a legacy draft does not rewrite its way records");
    assert.deepEqual(storedBefore.voltageRuns, syntheticForm.voltageRuns, "opening a legacy draft does not rewrite its voltage details");
    assert.deepEqual(storedBefore.identityCircuits, syntheticForm.identityCircuits, "opening a legacy draft does not rewrite its identity details");
    run.checks.push({ id: "old-draft-opens-without-migration", pass: true });

    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const initialSchedule = form.locator('[data-electrical-section="load-schedule"]');
    const initialConnectedTotal = await initialSchedule.locator(".electrical-schedule-total dd").first().innerText();
    assert.equal(initialConnectedTotal, "3.7 kW", "the synthetic legacy circuits start at 3.7 kW connected");

    const capture = async (file, moveRight = false) => {
      const wrap = form.locator("[data-electrical-circuit-entry-wrap]");
      await wrap.evaluate((element, right) => {
        element.scrollLeft = right ? element.scrollWidth - element.clientWidth : 0;
        element.scrollIntoView({ block: "center" });
      }, moveRight);
      const metrics = await wrap.evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft }));
      if (moveRight && metrics.scrollWidth > metrics.clientWidth) assert.ok(metrics.scrollLeft > 0, "the last table columns are reachable by horizontal scroll");
      const bytes = await page.screenshot({ path: join(dir, file), fullPage: false, animations: "disabled" });
      run.screenshots.push({ file: spec.name + "/" + file, bytes: bytes.length, sha256: sha256(bytes), scroll: metrics });
    };
    await capture("entry-table-left.png");
    await capture("entry-table-right.png", true);

    const idInput = () => form.locator('tr[data-electrical-circuit-entry-row][data-circuit-key="LIGHT-1"] [data-circuit-entry-field="id"]');
    for (const nextId of ["", "PUMP-1", "X".repeat(1001)]) {
      const before = await page.evaluate((key) => JSON.stringify(JSON.parse(localStorage.getItem(key)).drafts.electrical.form), seeded.formKey);
      await idInput().fill(nextId);
      await idInput().press("Tab");
      const notice = form.locator("[data-electrical-circuit-entry-error]");
      await notice.waitFor();
      assert.equal(await idInput().inputValue(), "LIGHT-1", "the " + nextId.length + "-character rename is refused without changing the listed id");
      const after = await page.evaluate((key) => JSON.stringify(JSON.parse(localStorage.getItem(key)).drafts.electrical.form), seeded.formKey);
      assert.equal(after, before, "refused ids leave saved records byte-for-byte unchanged");
    }
    run.checks.push({ id: "empty-duplicate-and-overlong-ids-refused-without-data-change", pass: true });

    const connectedLoad = light.locator('[data-circuit-entry-field="kw"]');
    await connectedLoad.fill("3.1");
    await connectedLoad.press("Control+z");
    const undoneValue = await connectedLoad.inputValue();
    assert.equal(undoneValue, "2.5", "native input undo restores the previous connected-load value");
    await connectedLoad.fill("3.1");
    await light.locator('[data-circuit-entry-field="load-source"]').fill("synthetic revised load schedule");
    await light.locator('[data-circuit-entry-field="board"]').fill("DB-2");
    await light.locator('[data-circuit-entry-field="way"]').fill("4");
    await light.locator('[data-circuit-entry-field="phase"]').selectOption("L3");
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");
    const loadDetail = form.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
    const wayDetail = form.locator('fieldset:has(> legend:text-is("Circuit way 1"))');
    assert.equal(await loadDetail.getByLabel("Board", { exact: true }).inputValue(), "DB-2");
    assert.equal(await loadDetail.getByLabel("Connected load (kW)", { exact: true }).inputValue(), "3.1");
    assert.equal(await loadDetail.getByLabel("Connected load (kW) source reference", { exact: true }).inputValue(), "synthetic revised load schedule");
    assert.equal(await loadDetail.locator('select[id$="-load-0-phase"]').inputValue(), "L3");
    assert.equal(await wayDetail.getByLabel("Board", { exact: true }).inputValue(), "DB-2");
    assert.equal(await wayDetail.getByLabel("Way number", { exact: true }).inputValue(), "4");
    assert.equal(await wayDetail.locator('select[id$="-way-0-phase"]').inputValue(), "L3");
    const afterTableEdit = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.deepEqual(afterTableEdit.voltageRuns, syntheticForm.voltageRuns, "editing table fields preserves the detailed legacy voltage run");
    assert.equal(afterTableEdit.identityCircuits[0].boardId, "DB-2");
    run.checks.push({ id: "table-edits-fill-existing-sections-and-change-total-input", pass: true, connectedKw: "3.1", board: "DB-2", way: "4", phase: "L3", undoRestored: undoneValue });

    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const editedSchedule = form.locator('[data-electrical-section="load-schedule"]');
    const editedConnectedTotal = await editedSchedule.locator(".electrical-schedule-total dd").first().innerText();
    assert.equal(editedConnectedTotal, "4.3 kW", "changing LIGHT-1 from 2.5 to 3.1 kW updates the schedule total from 3.7 to 4.3 kW");
    run.checks.push({ id: "connected-load-edit-updates-recalculated-total", pass: true, initialConnectedTotal, editedConnectedTotal });

    const longId = "LONG-CIRCUIT-" + "X".repeat(60);
    await form.getByRole("button", { name: "Add circuit row", exact: true }).click();
    const draft = form.locator("[data-circuit-entry-draft]");
    await draft.locator('[data-circuit-entry-draft-field="circuitId"]').fill(longId);
    await draft.locator('[data-circuit-entry-draft-field="boardId"]').fill("DB-1");
    await draft.locator('[data-circuit-entry-draft-field="connectedKw"]').fill("0.3");
    await draft.locator('[data-circuit-entry-draft-field="loadSourceReference"]').fill("synthetic load schedule, long-id row");
    await draft.locator('[data-circuit-entry-draft-field="wayNumber"]').fill("5");
    await draft.locator('[data-circuit-entry-draft-field="phase"]').selectOption("L1");
    await draft.getByRole("button", { name: "Save circuit row", exact: true }).click();
    const longRow = table.locator('tr[data-electrical-circuit-entry-row][data-circuit-key="' + longId.toUpperCase() + '"]');
    assert.equal(await longRow.locator('[data-circuit-entry-field="id"]').getAttribute("title"), longId);
    assert.equal(await longRow.locator('[data-circuit-entry-field="id"]').evaluate((element) => getComputedStyle(element).textOverflow), "ellipsis");
    assert.equal(await table.locator("tbody tr[data-electrical-circuit-entry-row]").count(), 3);
    run.checks.push({ id: "long-id-stays-in-its-cell-and-keeps-full-title", pass: true, idCharacters: longId.length });

    await form.getByRole("button", { name: "Add circuit row", exact: true }).click();
    const fan = form.locator("[data-circuit-entry-draft]");
    await fan.locator('[data-circuit-entry-draft-field="circuitId"]').fill("FAN-1");
    await fan.locator('[data-circuit-entry-draft-field="boardId"]').fill("DB-1");
    await fan.locator('[data-circuit-entry-draft-field="connectedKw"]').fill("0.7");
    await fan.locator('[data-circuit-entry-draft-field="wayNumber"]').fill("3");
    await fan.locator('[data-circuit-entry-draft-field="phase"]').selectOption("L1");
    await fan.locator('[data-circuit-entry-draft-field="includeVoltageDrop"]').check();
    const beforeMissingSource = await page.evaluate((key) => JSON.stringify(JSON.parse(localStorage.getItem(key)).drafts.electrical.form), seeded.formKey);
    await fan.getByRole("button", { name: "Save circuit row", exact: true }).click();
    assert.match(await form.locator("[data-electrical-circuit-entry-error]").innerText(), /source reference/i);
    assert.equal(await page.evaluate((key) => JSON.stringify(JSON.parse(localStorage.getItem(key)).drafts.electrical.form), seeded.formKey), beforeMissingSource);
    await fan.locator('[data-circuit-entry-draft-field="loadSourceReference"]').fill("synthetic load schedule, fan row");
    await fan.getByRole("button", { name: "Save circuit row", exact: true }).click();
    run.checks.push({ id: "new-entry-requires-user-entered-load-source-without-writing-on-refusal", pass: true });
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(saved.loads.find((row) => row.circuitId === "FAN-1").connectedKw.sourceReference, "synthetic load schedule, fan row");
    assert.equal(saved.assignments.find((row) => row.circuitId === "FAN-1").wayNumber, "3");
    const fanRun = saved.voltageRuns.find((row) => row.circuitId === "FAN-1");
    assert.ok(fanRun);
    assert.deepEqual(fanRun.nominalVoltageV, { value: "", sourceReference: "" });
    assert.equal(await table.locator("tbody tr[data-electrical-circuit-entry-row]").count(), 4);
    run.checks.push({ id: "new-row-writes-load-way-and-optional-blank-run", pass: true, circuitId: "FAN-1" });

    const voltage = form.locator('fieldset:has(> legend:text-is("Voltage drop"))');
    const fanRunDetail = voltage.locator("fieldset").nth(1);
    await fanRunDetail.locator('input[id$="-vd-1-shared-source"]').fill("synthetic cable and route notes, FAN-1");
    await fanRunDetail.locator('input[id$="-vd-1-voltage-value"]').fill("230");
    await fanRunDetail.locator('input[id$="-vd-1-current-value"]').fill("10");
    await fanRunDetail.locator('input[id$="-vd-1-length-value"]').fill("18");
    await fanRunDetail.locator('input[id$="-vd-1-mv-value"]').fill("3");
    await fanRunDetail.locator('input[id$="-vd-1-max-value"]').fill("4");
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");

    const importBox = form.locator("[data-load-schedule-import]");
    const csv = "circuit,board,way,load kw,circuit phase,way phase\nAUX-1,DB-1,6,0.4,L2,L2";
    await importBox.getByLabel("Circuit loads CSV (paste)", { exact: true }).fill(csv);
    await importBox.getByRole("button", { name: "Import circuit loads", exact: true }).click();
    assert.equal(await importBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
    await importBox.getByLabel("Circuit loads CSV (paste)", { exact: true }).fill(csv);
    await importBox.getByRole("button", { name: "Import circuit loads", exact: true }).click();
    assert.equal(await importBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved");
    const afterRepeatedImport = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(afterRepeatedImport.loads.filter((row) => row.circuitId === "AUX-1").length, 2);
    assert.equal(afterRepeatedImport.assignments.filter((row) => row.circuitId === "AUX-1").length, 2);
    assert.equal(new Set(afterRepeatedImport.loads.filter((row) => row.circuitId === "AUX-1").map((row) => row.connectedKw.sourceReference)).size, 2);
    const repeatedRow = table.locator('tr[data-electrical-circuit-entry-row][data-circuit-key="AUX-1"]');
    assert.match(await repeatedRow.locator("[data-circuit-entry-locked-reason]").innerText(), /2 load rows/);
    run.checks.push({ id: "repeated-paste-import-keeps-separate-source-batches-and-locks-ambiguous-row", pass: true });

    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const schedule = form.locator('[data-electrical-section="load-schedule"]');
    await schedule.waitFor();
    const scheduleText = (await schedule.innerText()).replace(/\s+/g, " ");
    const finalConnectedTotal = await schedule.locator(".electrical-schedule-total dd").first().innerText();
    assert.equal(finalConnectedTotal, "5.7 kW", "the final imported and added rows remain in the connected-load total");
    assert.match(scheduleText, /DB-1/);
    assert.match(scheduleText, /DB-2/);
    assert.match(scheduleText, /3\.1/);
    assert.match(scheduleText, /AUX-1 is listed more than once\. Only the first entry is counted\./);
    run.checks.push({ id: "calculated-schedule-shows-edited-and-imported-values", pass: true, finalConnectedTotal, schedule: scheduleText.slice(0, 700) });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, "the page has no horizontal overflow");
    run.checks.push({ id: "no-page-width-horizontal-overflow", pass: true, overflow, viewport: spec });
    await capture("entry-table-after-edits.png");
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60000 });
    const reloadedForm = await openElectrical(page);
    await reloadedForm.locator("[data-electrical-circuit-entry-table]").waitFor();
    assert.equal(await reloadedForm.locator("tbody tr[data-electrical-circuit-entry-row]").count(), 5);
    const reloaded = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).drafts.electrical.form, seeded.formKey);
    assert.equal(reloaded.loads.find((row) => row.circuitId === "LIGHT-1").connectedKw.value, "3.1");
    assert.equal(reloaded.loads.find((row) => row.circuitId === longId).connectedKw.value, "0.3");
    assert.ok(reloaded.voltageRuns.find((row) => row.circuitId === "FAN-1"));
    assert.equal(reloaded.voltageRuns.find((row) => row.circuitId === "LIGHT-1").routeLengthM.value, "18");
    run.checks.push({ id: "all-entry-edits-and-old-details-survive-reload", pass: true });
    await capture("entry-table-after-reload.png");
    await context.close();
    await browser.close();
  } catch (error) {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    throw error;
  }
}

mkdirSync(outputRoot, { recursive: true });
for (const viewport of viewports) await runViewport(viewport);
assert.deepEqual(evidence.browserErrors, [], "no uncaught browser errors: " + evidence.browserErrors.join(" | "));
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? "EXPECTED_RED: baseline has no one-row-per-circuit table" : "PASS";
const output = join(scriptDir, expectRed ? "red-harness.json" : "green-harness.json");
writeFileSync(output, JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, branch: evidence.source.branch, commit: evidence.source.commit, host: evidence.executionHost, viewports: evidence.runs.map((run) => ({ viewport: run.viewport, checks: run.checks.length, screenshots: run.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
