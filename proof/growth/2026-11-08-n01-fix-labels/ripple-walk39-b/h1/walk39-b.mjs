import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const [, , baseUrl, outputArg, mode, baselineCommit = ""] = process.argv;
if (!baseUrl || !outputArg || !["green", "expect-red"].includes(mode)) throw new Error("Usage: node walk39-b.mjs <url> <output-dir> <green|expect-red> [baseline-commit]");
if (mode === "expect-red" && !/^[a-f0-9]{40}$/.test(baselineCommit)) throw new Error("Expected-red mode needs the full baseline commit SHA.");
const harnessDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(harnessDir, "../../../../");
const outputDir = resolve(repoRoot, outputArg);
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const asciiProofText = (value) => value.replace(/\u00d7/g, "x").replace(/\u00f7/g, "/");
const servedCommit = mode === "expect-red" ? baselineCommit : git(["rev-parse", "HEAD"]);
const evidence = {
  schema: "xray.walk39.electrical-b/v1",
  mode,
  baseUrl,
  host: hostname(),
  node: process.version,
  branch: git(["branch", "--show-current"]),
  servedCommit,
  currentHead: git(["rev-parse", "HEAD"]),
  viewports: [],
  screenshots: [],
};
mkdirSync(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const form = (page) => page.locator("form[data-electrical-worksheet]");
const section = (page, name) => form(page).locator('fieldset:has(> legend:text-is("' + name + '"))').first();
const boardRow = (page, index) => section(page, "Board ways and spares").locator('fieldset:has(> legend:text-is("Board ' + index + '"))').first();

async function openElectrical(page, firstLoad = false) {
  if (await form(page).count() > 0) return;
  if (firstLoad) {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  }
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) {
    await workbench.locator("> summary").click();
  }
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  await form(page).waitFor();
}
async function setOperand(row, label, value, source) {
  await row.getByLabel(label, { exact: true }).fill(value);
  if (source !== undefined) await row.getByLabel(label + " source reference", { exact: true }).fill(source);
}
async function addBoard(page, index, boardId) {
  const boards = section(page, "Board ways and spares");
  await boards.getByRole("button", { name: "Add board", exact: true }).click();
  const row = boardRow(page, index);
  await row.waitFor();
  await row.getByLabel("Board", { exact: true }).fill(boardId);
  await row.getByLabel("Total ways", { exact: true }).fill(index === 1 ? "12" : "6");
  await row.getByLabel("Source reference for the number of ways", { exact: true }).fill("SYNTHETIC board schedule, revision A");
}
async function addCircuit(page, index, circuitId, boardId, description) {
  const identity = section(page, "Circuit identity");
  await identity.getByRole("button", { name: "Add listed circuit", exact: true }).click();
  const row = identity.locator('fieldset:has(> legend:text-is("Listed circuit ' + index + '"))').first();
  await row.waitFor();
  await row.getByLabel("Listed circuit", { exact: true }).fill(circuitId);
  await row.getByLabel("Listed circuit board", { exact: true }).fill(boardId);
  await row.getByLabel("Listed circuit description", { exact: true }).fill(description);
  await row.getByLabel("Listed circuit source reference", { exact: true }).fill("SYNTHETIC circuit list, revision A");
}
async function addLoad(page, index, circuitId, boardId, phase, kw, diversity) {
  const loads = section(page, "Load schedule");
  await loads.getByRole("button", { name: "Add circuit load", exact: true }).click();
  const row = loads.locator('fieldset:has(> legend:text-is("Circuit load ' + index + '"))').first();
  await row.waitFor();
  await row.getByLabel("Circuit", { exact: true }).fill(circuitId);
  await row.getByLabel("Board", { exact: true }).fill(boardId);
  await row.locator("select").first().selectOption(phase);
  await setOperand(row, "Connected load (kW)", kw, "SYNTHETIC load schedule, revision A");
  await setOperand(row, "Diversity factor (0 to 1, optional)", diversity, "SYNTHETIC circuit diversity note, revision A");
}
async function addVoltageRun(page) {
  const voltage = section(page, "Voltage drop");
  await voltage.getByRole("button", { name: "Add voltage drop run", exact: true }).click();
  const run = voltage.locator('fieldset:has(> legend:text-is("Run 1"))').first();
  await run.waitFor();
  await run.getByLabel("Circuit", { exact: true }).fill("RG1");
  await run.getByLabel("Source for the figures on this run", { exact: true }).fill("SYNTHETIC voltage-drop inputs, revision A");
  const voltageLabel = mode === "expect-red" ? "Nominal voltage (V)" : "Supply nominal voltage (V)";
  await run.getByLabel(voltageLabel, { exact: true }).fill("400");
  await run.getByLabel("Load current (A)", { exact: true }).fill("10.4");
  await run.getByLabel("Route length (m)", { exact: true }).fill("32");
  await run.getByLabel("Cable drop (mV per amp per metre)", { exact: true }).fill("5");
  await run.getByLabel("Allowed drop (% of nominal)", { exact: true }).fill("5");
  const pf = run.getByLabel("Power factor (typed, 0 to 1)", { exact: true });
  let estimate = null;
  let copiedCurrent = null;
  if (await pf.count() === 1) {
    await setOperand(run, "Power factor (typed, 0 to 1)", "0.9", "SYNTHETIC power-factor assumption, revision A");
    const estimateText = (await run.locator("[data-electrical-current-estimate]").innerText()).replace(/\s+/g, " ").trim();
    assert.match(estimateText, /Calculated starting value: 21\.17 A/);
    assert.match(estimateText, /calculated, not measured/i);
    await run.getByRole("button", { name: "Use calculated starting current", exact: true }).click();
    copiedCurrent = await run.getByLabel("Load current (A)", { exact: true }).inputValue();
    assert.equal(copiedCurrent, "21.17");
    await run.getByLabel("Load current (A)", { exact: true }).fill("10.4");
    await run.getByLabel("Load current (A) source reference", { exact: true }).fill("SYNTHETIC hand-checked current, revision A");
    estimate = estimateText;
  }
  return { run, estimate, copiedCurrent };
}
async function calculate(page) {
  const button = form(page).getByRole("button", { name: "Calculate electrical draft", exact: true });
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await form(page).locator('[data-electrical-result="true"]').waitFor();
}
async function capture(page, viewport, name) {
  const directory = join(outputDir, viewport.name);
  mkdirSync(directory, { recursive: true });
  const file = join(directory, name);
  const bytes = await page.screenshot({ path: file });
  const record = { file: relative(repoRoot, file).replaceAll("\\", "/"), bytes: bytes.length, sha256: sha256(bytes), viewport: viewport.name };
  evidence.screenshots.push(record);
  return record;
}
async function boardCards(schedule) {
  return schedule.locator(".electrical-schedule-card").evaluateAll((nodes) =>
    Object.fromEntries(nodes.map((node) => [node.querySelector("h4")?.textContent?.trim() ?? "unknown", node.innerText.replace(/\s+/g, " ").trim()])));
}
function assertNoUnexpectedBrowserFailures(record) {
  assert.deepEqual(record.pageErrors, [], "No uncaught page errors");
  assert.deepEqual(record.httpFailures.filter((failure) => !failure.url.includes("/api/auth/get-session")), [], "No unexpected HTTP failures");
  const unexpectedFailed = record.failedRequests.filter((entry) => !(entry.url.includes("/api/pricing-research") && entry.error === "net::ERR_ABORTED"));
  assert.deepEqual(unexpectedFailed, [], "No unexpected failed browser requests");
  const unknown = record.consoleErrors.filter((entry) => {
    const knownAuth404 = /404|Failed to load resource/i.test(entry.text)
      && (entry.locationUrl.includes("/api/auth/get-session") || entry.locationUrl === "");
    return !knownAuth404;
  });
  assert.deepEqual(unknown, [], "No unexpected browser console errors");
}
async function runViewport(viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const browserRecord = { pageErrors: [], consoleErrors: [], httpFailures: [], failedRequests: [] };
  page.on("pageerror", (error) => browserRecord.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") browserRecord.consoleErrors.push({ text: message.text(), locationUrl: message.location().url ?? "" });
  });
  page.on("response", (response) => {
    if (response.status() >= 400) browserRecord.httpFailures.push({ status: response.status(), url: response.url() });
  });
  page.on("requestfailed", (request) => browserRecord.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));
  const runRecord = { viewport: viewport.name, size: { width: viewport.width, height: viewport.height }, checks: [], browser: browserRecord };
  try {
    await openElectrical(page, true);
    await addBoard(page, 1, "MB-1");
    await addBoard(page, 2, "SB-2");
    await addCircuit(page, 1, "C1", "MB-1", "Synthetic main load");
    await addCircuit(page, 2, "RG1", "SB-2", "Synthetic range");
    await addLoad(page, 1, "C1", "MB-1", "L1", "3.8", "0.5");
    await addLoad(page, 2, "RG1", "SB-2", "3-phase", "13.2", "0.8");
    const voltageRun = await addVoltageRun(page);
      const feedTypeFields = await section(page, "Board ways and spares").locator("label").filter({ hasText: "Fed from" }).count();

    if (mode === "expect-red") {
      assert.equal(feedTypeFields, 0, "Baseline has no optional board feed control.");
      await capture(page, viewport, "01-baseline-board-form.png");
      await calculate(page);
      const result = form(page).locator('[data-electrical-result="true"]');
      const schedule = result.locator('[data-electrical-section="load-schedule"]');
      const scheduleText = (await schedule.innerText()).replace(/\s+/g, " ").trim();
      const cards = await boardCards(schedule);
      const voltageText = (await result.locator('[data-electrical-section="voltage-drop"]').innerText()).replace(/\s+/g, " ").trim();
      const diagram = result.locator("[data-electrical-single-line] svg");
      const feedEdges = await diagram.locator("[data-feed-edge]").count();
      const estimateCount = await section(page, "Voltage drop").locator("[data-electrical-current-estimate]").count();
      assert.match(cards["Board MB-1"], /3\.8 kW/);
      assert.match(cards["Board SB-2"], /13\.2 kW/);
      assert.match(cards["All boards total"], /17 kW/);
      assert.doesNotMatch(cards["Board MB-1"], /17 kW/, "Baseline does not roll the child load into MB-1.");
      assert.doesNotMatch(scheduleText, /Connected load including fed boards/);
      assert.equal(feedEdges, 0, "Baseline diagram has no stated board-feed edge.");
      assert.equal(estimateCount, 0, "Baseline has no schedule-current suggestion.");
      assert.match(voltageText, /1\.664/);
      assert.doesNotMatch(voltageText, /2\.914|1\.25/);
      runRecord.checks.push({ id: "baseline-missing-board-feed-rollup-submain-and-current", pass: true, feedTypeFields, boardCards: cards, feedEdges, currentSuggestionCount: estimateCount, voltageResult: voltageText });
      await schedule.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "02-baseline-results.png");
    } else {
      assert.equal(feedTypeFields, 2, "Current worksheet exposes feed state for each board.");
      const mainFeedType = boardRow(page, 1).locator("label").filter({ hasText: "Fed from" }).first().locator("select");
      const subFeedType = boardRow(page, 2).locator("label").filter({ hasText: "Fed from" }).first().locator("select");
      assert.equal(await mainFeedType.inputValue(), "not stated");
      assert.equal(await subFeedType.inputValue(), "not stated");
      await calculate(page);
      const initialSchedule = form(page).locator('[data-electrical-result="true"] [data-electrical-section="load-schedule"]');
      const initialText = (await initialSchedule.innerText()).replace(/\s+/g, " ").trim();
      assert.match(initialText, /No supply stated/);
      await initialSchedule.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "01-legacy-default-no-supply.png");

      const main = await boardRow(page, 1);
      const sub = await boardRow(page, 2);
      await main.locator("label").filter({ hasText: "Fed from" }).first().locator("select").selectOption("supply");
      await sub.locator("label").filter({ hasText: "Fed from" }).first().locator("select").selectOption("board");
      await sub.locator("label").filter({ hasText: "Fed from board" }).first().locator("select").selectOption("MB-1");
      await setOperand(sub, "Feed diversity factor (0 to 1, optional)", "0.5", "SYNTHETIC feeder diversity note, revision A");
      await setOperand(sub, "Incoming submain drop (V, optional)", "1.25", "SYNTHETIC submain calculation, revision A");
      await calculate(page);

      const result = form(page).locator('[data-electrical-result="true"]');
      const schedule = result.locator('[data-electrical-section="load-schedule"]');
      const scheduleText = (await schedule.innerText()).replace(/\s+/g, " ").trim();
      const cards = await boardCards(schedule);
      const mainCard = cards["Board MB-1"];
      const subCard = cards["Board SB-2"];
      const totalCard = cards["All boards total"];
      assert.match(mainCard, /Connected load including fed boards 17 kW/);
      assert.match(mainCard, /Demand 8\.5 kW/);
      assert.match(mainCard, /L1 connected 8\.2 kW/);
      assert.match(mainCard, /L2 connected 4\.4 kW/);
      assert.match(mainCard, /L3 connected 4\.4 kW/);
      assert.match(subCard, /Fed from MB-1/);
      assert.match(subCard, /Fed-board diversity factor 0\.5 \(SYNTHETIC feeder diversity note, revision A\)/);
      assert.match(subCard, /Incoming submain drop 1\.25 V \(SYNTHETIC submain calculation, revision A\)/);
      assert.match(totalCard, /Connected load 17 kW/);
      assert.match(totalCard, /Demand 8\.5 kW/);
      assert.ok((scheduleText.match(/\b13\.2 kW\b/g) ?? []).length >= 1);
      runRecord.checks.push({ id: "connected-demand-and-phase-roll-up", pass: true, mainBoard: mainCard, subBoard: subCard, allBoards: totalCard });
      await schedule.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "02-board-rollup.png");

      assert.ok(voltageRun.estimate, "Current suggestion is available on the matching scheduled load.");
      assert.equal(voltageRun.copiedCurrent, "21.17", "Starting current can be copied then overwritten.");
      const currentInput = await voltageRun.run.getByLabel("Load current (A)", { exact: true }).inputValue();
      const currentSource = await voltageRun.run.getByLabel("Load current (A) source reference", { exact: true }).inputValue();
      assert.equal(currentInput, "10.4");
      assert.match(currentSource, /SYNTHETIC hand-checked current/);
      runRecord.checks.push({ id: "typed-sourced-schedule-current-remains-editable", pass: true, suggestion: asciiProofText(voltageRun.estimate), copiedCurrent: voltageRun.copiedCurrent, overriddenCurrent: currentInput, overriddenCurrentSource: currentSource });

      const voltageResult = result.locator('[data-electrical-section="voltage-drop"]');
      const voltageText = (await voltageResult.innerText()).replace(/\s+/g, " ").trim();
      assert.match(voltageText, /1\.664 V \+ 1\.25 V = 2\.914 V/);
      assert.match(voltageText, /0\.7285%/);
      assert.match(voltageText, /SYNTHETIC submain calculation, revision A/);
      await voltageResult.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "03-voltage-path-total.png");
      runRecord.checks.push({ id: "sourced-submain-added-to-circuit-drop", pass: true, result: voltageText });

      const diagram = result.locator("[data-electrical-single-line] svg");
      const edges = await diagram.locator("[data-feed-edge]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-feed-edge")));
      assert.ok(edges.includes("supply-to-board"));
      assert.ok(edges.includes("board-to-board"));
      const supplyNode = await diagram.locator('[data-feed-node="supply"]').count();
      const boardNodes = await diagram.locator('[data-feed-node="board"]').count();
      assert.equal(supplyNode, 1);
      assert.equal(boardNodes, 2);
      await result.locator('[data-electrical-section="single-line-diagram"]').evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "04-supply-to-board-diagram.png");
      runRecord.checks.push({ id: "single-line-supply-to-main-to-sub-board", pass: true, edges, supplyNode, boardNodes });

      const overflow = await page.evaluate(() => ({ viewportWidth: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }));
      assert.ok(overflow.documentWidth <= overflow.viewportWidth, "Document has horizontal overflow: " + JSON.stringify(overflow));
      await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await openElectrical(page);
      assert.equal(await boardRow(page, 1).locator("label").filter({ hasText: "Fed from" }).first().locator("select").inputValue(), "supply");
      assert.equal(await boardRow(page, 2).locator("label").filter({ hasText: "Fed from" }).first().locator("select").inputValue(), "board");
      assert.equal(await boardRow(page, 2).locator("label").filter({ hasText: "Fed from board" }).first().locator("select").inputValue(), "MB-1");
      assert.equal(await boardRow(page, 2).getByLabel("Incoming submain drop (V, optional)", { exact: true }).inputValue(), "1.25");
      const persistedRun = section(page, "Voltage drop").locator('fieldset:has(> legend:text-is("Run 1"))');
      const persistedCurrent = await persistedRun.getByLabel("Load current (A)", { exact: true }).inputValue();
      assert.equal(persistedCurrent, "10.4");
      await calculate(page);
      const persistedResult = form(page).locator('[data-electrical-result="true"]');
      const persistedSchedule = (await persistedResult.locator('[data-electrical-section="load-schedule"]').innerText()).replace(/\s+/g, " ").trim();
      const persistedVoltage = (await persistedResult.locator('[data-electrical-section="voltage-drop"]').innerText()).replace(/\s+/g, " ").trim();
      assert.match(persistedSchedule, /Connected load including fed boards 17 kW/);
      assert.match(persistedVoltage, /1\.664 V \+ 1\.25 V = 2\.914 V/);
      assert.match(persistedVoltage, /0\.7285%/);
      runRecord.checks.push({ id: "board-feed-load-current-and-run-survive-reload", pass: true, persistedCurrent, mainBoardValueVisible: persistedSchedule.includes("17 kW"), voltageResultVisible: persistedVoltage.includes("2.914 V") });
      await persistedResult.locator('[data-electrical-section="voltage-drop"]').evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
      await capture(page, viewport, "05-after-reload.png");
      runRecord.layout = overflow;
    }
    assertNoUnexpectedBrowserFailures(browserRecord);
    evidence.viewports.push(runRecord);
    console.log(mode + " " + viewport.name + " PASS");
  } catch (failure) {
    evidence.viewports.push({ viewport: viewport.name, error: failure instanceof Error ? failure.message : String(failure), browser: browserRecord });
    throw failure;
  } finally {
    await context.close();
  }
}
try {
  for (const viewport of viewports) await runViewport(viewport);
  evidence.finishedAt = new Date().toISOString();
  evidence.pass = true;
} catch (failure) {
  evidence.finishedAt = new Date().toISOString();
  evidence.pass = false;
  evidence.error = failure instanceof Error ? failure.message : String(failure);
  throw failure;
} finally {
  writeFileSync(join(outputDir, "run.json"), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log("Walk 39 item B " + mode + " proof passed at desktop and tablet.");
