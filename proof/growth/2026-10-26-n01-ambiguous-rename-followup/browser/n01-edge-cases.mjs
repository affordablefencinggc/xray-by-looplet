import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const repoRoot = resolve(browserDir, "..", "..", "..", "..");
const diagramRed = process.argv.includes("--diagram-expect-red");
const red = process.argv.includes("--expect-red") || diagramRed;
const urlArg = process.argv.find(arg => arg.startsWith("--url="));
const url = urlArg ? urlArg.slice(6) : "http://127.0.0.1:8101/";
const commitArg = process.argv.find(arg => arg.startsWith("--source-commit="));
const commit = commitArg ? commitArg.slice(16) : git(["rev-parse", "HEAD"]);
const branch = git(["branch", "--show-current"]) || "unknown";
const runName = diagramRed ? "runs-red-diagram" : red ? "runs-red" : "runs-green";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const evidence = {
  schema: "xray.electrical.n01-edge-cases/v1",
  mode: diagramRed ? "diagram-expect-red" : red ? "expect-red" : "green",
  result: "running",
  baseUrl: url,
  headless: true,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch, commit },
  fixture: "Synthetic DB-1 and DB-2, LGT-2, PMP-3, X-9 and 3PH-1 only.",
  runs: [],
  browserErrors: [],
  httpErrors: [],
};

function git(args) {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
}
function legendSelector(name) {
  return 'fieldset:has(> legend:text-is("' + name + '"))';
}
async function click(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
}
async function fill(locator, value) {
  await locator.scrollIntoViewIfNeeded();
  await locator.fill(value);
}
async function add(form, parentName, buttonName, childName) {
  const parent = form.locator(legendSelector(parentName));
  await click(parent.getByRole("button", { name: buttonName, exact: true }));
  const row = parent.locator(legendSelector(childName)).last();
  await row.waitFor();
  return row;
}
async function open(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate(el => el.hasAttribute("open")))) await click(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator("form[data-electrical-worksheet]");
  await form.waitFor();
  return form;
}
async function circuit(form, index, id) {
  const row = await add(form, "Circuit identity", "Add listed circuit", "Listed circuit " + (index + 1));
  await fill(row.getByLabel("Listed circuit", { exact: true }), id);
  await fill(row.getByLabel("Listed circuit board", { exact: true }), "DB-1");
  await fill(row.getByLabel("Listed circuit description", { exact: true }), "Synthetic " + id);
  await fill(row.getByLabel("Listed circuit source reference", { exact: true }), "Synthetic registry row " + (index + 1));
  return row;
}
async function board(form, index, id, ways) {
  const row = await add(form, "Board ways and spares", "Add board", "Board " + (index + 1));
  await fill(row.getByLabel("Board", { exact: true }), id);
  await fill(row.getByLabel("Total ways", { exact: true }), String(ways));
  await fill(row.getByLabel("Source reference for the number of ways", { exact: true }), "Synthetic board row " + (index + 1));
  return row;
}
async function load(form, index, id, kw, phase) {
  const row = await add(form, "Load schedule", "Add circuit load", "Circuit load " + (index + 1));
  await fill(row.getByLabel("Circuit", { exact: true }), id);
  await fill(row.getByLabel("Board", { exact: true }), "DB-1");
  const phaseField = row.locator("select");
  if (await phaseField.count()) await phaseField.selectOption(phase);
  await fill(row.getByLabel("Connected load (kW)", { exact: true }), String(kw));
  await fill(row.getByLabel("Connected load (kW) source reference", { exact: true }), "Synthetic load row " + (index + 1));
  return row;
}
async function way(form, index, id, num, phase) {
  const row = await add(form, "Board ways and spares", "Add circuit way", "Circuit way " + (index + 1));
  await fill(row.getByLabel("Board", { exact: true }), "DB-1");
  await fill(row.getByLabel("Circuit", { exact: true }), id);
  await fill(row.getByLabel("Way number", { exact: true }), String(num));
  const phaseField = row.locator("select");
  if (await phaseField.count()) await phaseField.selectOption(phase);
  return row;
}
async function capture(page, spec, run, file, label) {
  const output = join(browserDir, runName, spec.name, file);
  mkdirSync(dirname(output), { recursive: true });
  const bytes = await page.screenshot({ path: output, animations: "disabled" });
  const record = {
    file: (runName + "/" + spec.name + "/" + file).replaceAll("\\", "/"),
    label,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  assert.deepEqual([record.width, record.height], [spec.width, spec.height]);
  run.screenshots.push(record);
}
async function createPage(browser, spec, run) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on("console", msg => { if (msg.type() === "error") evidence.browserErrors.push(spec.name + " console: " + msg.text() + " at " + msg.location().url); });
  page.on("pageerror", err => evidence.browserErrors.push(spec.name + " page: " + err.message));
  page.on("response", response => { if (response.status() >= 400) evidence.httpErrors.push(spec.name + " http " + response.status() + " " + response.url()); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  const ua = await page.evaluate(() => navigator.userAgent);
  assert.match(ua, /HeadlessChrome|headless/i, "headless browser UA required");
  run.userAgent = ua;
  return { context, page };
}
async function baseline(spec, browser) {
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  {
    const state = await createPage(browser, spec, run);
    const form = await open(state.page);
    const row = await circuit(form, 0, "LGT-2");
    await board(form, 0, "DB-1", 12);
    const loadRow = await load(form, 0, "LGT-2", 11.5, "L1");
    const wayRow = await way(form, 0, "LGT-2", 1, "L1");
    const id = row.getByLabel("Listed circuit", { exact: true });
    await fill(id, "");
    await click(row.getByLabel("Listed circuit board", { exact: true }));
    assert.equal(await id.inputValue(), "");
    assert.equal(await loadRow.getByLabel("Circuit", { exact: true }).inputValue(), "");
    assert.equal(await wayRow.getByLabel("Circuit", { exact: true }).inputValue(), "");
    assert.equal(await form.locator("[data-circuit-rename-error]").count(), 0);
    run.checks.push({ id: "expected-red-empty-id-was-accepted-and-linked-ids-cleared", pass: true });
    await row.scrollIntoViewIfNeeded();
    await capture(state.page, spec, run, "baseline-empty-rename.png", "Baseline accepted an empty circuit ID and blanked linked schedule IDs.");
    await state.context.close();
  }
  {
    const state = await createPage(browser, spec, run);
    const form = await open(state.page);
    const row = await circuit(form, 0, "LGT-2");
    const other = await circuit(form, 1, "PMP-3");
    await board(form, 0, "DB-1", 12);
    const loadRow = await load(form, 0, "LGT-2", 11.5, "L1");
    const wayRow = await way(form, 0, "LGT-2", 1, "L1");
    const id = row.getByLabel("Listed circuit", { exact: true });
    await fill(id, "PMP-3");
    await click(row.getByLabel("Listed circuit board", { exact: true }));
    assert.equal(await id.inputValue(), "PMP-3");
    assert.equal(await other.getByLabel("Listed circuit", { exact: true }).inputValue(), "PMP-3");
    assert.equal(await loadRow.getByLabel("Circuit", { exact: true }).inputValue(), "PMP-3");
    assert.equal(await wayRow.getByLabel("Circuit", { exact: true }).inputValue(), "PMP-3");
    assert.equal(await form.locator("[data-circuit-rename-error]").count(), 0);
    run.checks.push({ id: "expected-red-duplicate-id-was-accepted-and-linked-ids-overwritten", pass: true });
    await row.scrollIntoViewIfNeeded();
    await capture(state.page, spec, run, "baseline-duplicate-rename.png", "Baseline accepted the duplicate ID and rewrote the load and way IDs.");
    await state.context.close();
  }
}
async function assertLinks(form, expected) {
  const specs = [
    ["Load schedule", "Circuit load 1", "Circuit"],
    ["Board ways and spares", "Circuit way 1", "Circuit"],
    ["Protection", "Protected circuit 1", "Circuit"],
    ["Protection", "Device 1", "Protects circuit"],
    ["Test records and handover", "Required test 1", "Circuit"],
    ["Test records and handover", "Test result 1", "Result circuit"],
  ];
  for (const item of specs) {
    assert.equal(await form.locator(legendSelector(item[0])).locator(legendSelector(item[1])).getByLabel(item[2], { exact: true }).inputValue(), expected);
  }
  assert.equal(await form.locator(legendSelector("Containment routes")).locator(legendSelector("Route 1")).getByLabel("Route circuits", { exact: true }).inputValue(), expected + ", AUX");
}
async function linkedRecords(form) {
  const protection = await add(form, "Protection", "Add protected circuit", "Protected circuit 1");
  await fill(protection.getByLabel("Circuit", { exact: true }), "LGT-2");
  const device = await add(form, "Protection", "Add device", "Device 1");
  await fill(device.getByLabel("Device", { exact: true }), "CB-LGT");
  await fill(device.getByLabel("Protects circuit", { exact: true }), "LGT-2");
  const req = await add(form, "Test records and handover", "Add required test", "Required test 1");
  await fill(req.getByLabel("Circuit", { exact: true }), "LGT-2");
  await fill(req.getByLabel("Test", { exact: true }), "Continuity");
  await fill(req.getByLabel("Unit", { exact: true }), "ohm");
  const result = await add(form, "Test records and handover", "Add test result", "Test result 1");
  await fill(result.getByLabel("Result", { exact: true }), "T-LGT");
  await fill(result.getByLabel("Result circuit", { exact: true }), "LGT-2");
  await fill(result.getByLabel("Result test", { exact: true }), "Continuity");
  await fill(result.getByLabel("Measured value", { exact: true }), "0.4");
  await fill(result.getByLabel("Measured unit", { exact: true }), "ohm");
  const route = await add(form, "Containment routes", "Add route", "Route 1");
  await fill(route.getByLabel("Route", { exact: true }), "R-01");
  await fill(route.getByLabel("Route circuits", { exact: true }), "LGT-2, AUX");
}
async function baselineDiagram(spec, browser) {
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const state = await createPage(browser, spec, run);
  const page = state.page;
  const form = await open(page);
  await circuit(form, 0, "LGT-2");
  await circuit(form, 1, "PMP-3");
  await circuit(form, 2, "3PH-1");
  await board(form, 0, "DB-1", 12);
  await board(form, 1, "DB-2", 6);
  await load(form, 0, "LGT-2", 11.5, "L1");
  await load(form, 1, "PMP-3", 3.2, "L2");
  await load(form, 2, "X-9", 2.4, "L3");
  await load(form, 3, "3PH-1", 4, "3-phase");
  await way(form, 0, "LGT-2", 1, "L1");
  await way(form, 1, "LGT-2", 2, "L2");
  await way(form, 2, "PMP-3", 3, "L2");
  await way(form, 3, "3PH-1", 5, "not stated");
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const result = form.locator('[data-electrical-result="true"]');
  await result.waitFor();
  const svg = result.locator('[data-electrical-single-line] svg');
  await svg.waitFor();
  const facts = await svg.evaluate(element => {
    const nodes = Array.from(element.querySelectorAll('g[data-node-kind]'));
    return {
      nodes: nodes.map(item => ({
        kind: item.getAttribute("data-node-kind"),
        id: item.getAttribute("data-circuit-id") || item.getAttribute("data-board-id") || "",
        label: item.querySelector(".node-label")?.textContent || "",
        title: item.querySelector("title")?.textContent || "",
      })),
      text: element.textContent || "",
      summaries: element.querySelectorAll(".diagram-summary").length,
    };
  });
  const loadNodes = facts.nodes.filter(item => item.kind === "load");
  const boardNodes = facts.nodes.filter(item => item.kind === "board");
  assert.equal(loadNodes.length, 4, "baseline shows one load node per way row, duplicating a two-way circuit");
  assert.equal(loadNodes.filter(item => item.label.startsWith("11.5 kW on")).length, 2);
  assert.equal(boardNodes.length, 4, "baseline repeats its board once for each circuit-way row");
  assert.equal(boardNodes.some(item => item.id === "DB-2"), false, "baseline omits a board with no listed circuit");
  assert.equal(facts.nodes.some(item => item.id === "X-9"), false, "baseline omits a schedule circuit absent from the registry");
  assert.equal(facts.summaries, 0, "baseline has no diagram-versus-schedule total");
  run.checks.push({ id: "expected-red-double-load-and-unreported-omissions", pass: true, loadNodes: loadNodes.length, duplicated11_5: 2, repeatedBoardNodes: boardNodes.length, unlistedX9: false, emptyBoardDB2: false, diagramSummaryCount: 0 });
  await result.locator('[data-electrical-section="single-line-diagram"]').scrollIntoViewIfNeeded();
  await capture(page, spec, run, "baseline-diagram-double-count.png", "Baseline repeats an 11.5 kW load for two ways, repeats DB-1, omits X-9 and DB-2, and shows no total comparison.");
  await state.context.close();
}
async function green(spec, browser) {
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const state = await createPage(browser, spec, run);
  const page = state.page;
  const form = await open(page);
  const first = await circuit(form, 0, "LGT-2");
  await circuit(form, 1, "PMP-3");
  await circuit(form, 2, "3PH-1");
  await board(form, 0, "DB-1", 12);
  await board(form, 1, "DB-2", 6);
  await linkedRecords(form);
  await load(form, 0, "LGT-2", 11.5, "L1");
  await way(form, 0, "LGT-2", 1, "L1");
  const id = first.getByLabel("Listed circuit", { exact: true });
  await fill(id, "");
  await click(first.getByLabel("Listed circuit board", { exact: true }));
  assert.equal(await id.inputValue(), "LGT-2");
  const blankError = await form.locator("[data-circuit-rename-error]").innerText();
  assert.match(blankError, /cannot be empty.*previous id and linked records were kept/i);
  await assertLinks(form, "LGT-2");
  run.checks.push({ id: "empty-rename-refused-and-records-unchanged", pass: true, message: blankError });
  await first.scrollIntoViewIfNeeded();
  await capture(page, spec, run, "refused-empty-rename.png", "Empty circuit ID was refused and every linked record remained unchanged.");

  await fill(id, "PMP-3");
  await click(first.getByLabel("Listed circuit board", { exact: true }));
  assert.equal(await id.inputValue(), "LGT-2");
  const duplicateError = await form.locator("[data-circuit-rename-error]").innerText();
  assert.match(duplicateError, /PMP-3 already exists.*previous id and linked records were kept/i);
  await assertLinks(form, "LGT-2");
  run.checks.push({ id: "duplicate-rename-refused-and-records-unchanged", pass: true, message: duplicateError });
  await first.scrollIntoViewIfNeeded();
  await capture(page, spec, run, "refused-duplicate-rename.png", "Duplicate circuit ID was refused and every linked record remained unchanged.");

  await fill(id, "LGT-9");
  await click(first.getByLabel("Listed circuit board", { exact: true }));
  await assertLinks(form, "LGT-9");
  const longId = "CIRCUIT-IDENTIFIER-01234567890123456789";
  await fill(id, longId);
  await click(first.getByLabel("Listed circuit board", { exact: true }));
  await assertLinks(form, longId);
  run.checks.push({ id: "rename-propagates-to-containment-protection-and-tests", pass: true, circuitId: longId });

  await click(form.locator(legendSelector("Protection")).getByRole("button", { name: "Remove protected circuit 1", exact: true }));
  await click(form.locator(legendSelector("Protection")).getByRole("button", { name: "Remove device 1", exact: true }));
  await click(form.locator(legendSelector("Test records and handover")).getByRole("button", { name: "Remove required test 1", exact: true }));
  await click(form.locator(legendSelector("Test records and handover")).getByRole("button", { name: "Remove test result 1", exact: true }));
  await click(form.locator(legendSelector("Containment routes")).getByRole("button", { name: "Remove route 1", exact: true }));

  const lgt = form.locator(legendSelector("Load schedule")).locator(legendSelector("Circuit load 1"));
  await fill(lgt.getByLabel("Circuit", { exact: true }), longId);
  await fill(lgt.getByLabel("Board", { exact: true }), "DB-1");
  await lgt.locator("select").selectOption("L1");
  await fill(lgt.getByLabel("Connected load (kW)", { exact: true }), "11.5");
  await fill(lgt.getByLabel("Connected load (kW) source reference", { exact: true }), "Synthetic load row 1");
  await load(form, 1, "PMP-3", 3.2, "L2");
  await load(form, 2, "X-9", 2.4, "L3");
  await load(form, 3, "3PH-1", 4.0, "3-phase");
  const ways = form.locator(legendSelector("Board ways and spares"));
  const firstWay = ways.locator(legendSelector("Circuit way 1"));
  await fill(firstWay.getByLabel("Board", { exact: true }), "DB-1");
  await fill(firstWay.getByLabel("Circuit", { exact: true }), longId);
  await fill(firstWay.getByLabel("Way number", { exact: true }), "1");
  await firstWay.locator("select").selectOption("L1");
  await way(form, 1, longId, 2, "L2");
  await way(form, 2, "PMP-3", 3, "L2");
  await way(form, 3, "X-9", 4, "L3");
  await way(form, 4, "3PH-1", 5, "not stated");

  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const result = form.locator('[data-electrical-result="true"]');
  try {
    await result.waitFor({ timeout: 10000 });
  } catch (error) {
    console.log(JSON.stringify({
      debug: "calculate-result-missing",
      browserErrors: evidence.browserErrors,
      httpErrors: evidence.httpErrors,
      buttonDisabled: await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).isDisabled(),
      formText: (await form.innerText()).slice(-2500),
      resultCount: await result.count(),
      pageErrors: await page.locator('[role="alert"]').allTextContents(),
    }, null, 2));
    throw error;
  }
  const section = result.locator('[data-electrical-section="single-line-diagram"]');
  const wrap = result.locator("[data-electrical-single-line]");
  const svg = wrap.locator("svg");
  await svg.waitFor();
  const facts = await svg.evaluate(element => {
    const nodes = Array.from(element.querySelectorAll('g[data-node-kind]'));
    const boardIds = Array.from(element.querySelectorAll('g[data-node-kind="board"]')).map(item => item.getAttribute("data-board-id"));
    const loads = nodes.filter(item => item.getAttribute("data-node-kind") === "load").map(item => item.querySelector(".node-label")?.textContent || "");
    const nodeFacts = nodes.map(item => ({
      kind: item.getAttribute("data-node-kind"),
      id: item.getAttribute("data-circuit-id") || item.getAttribute("data-board-id") || "",
      label: item.querySelector(".node-label")?.textContent || "",
      title: item.querySelector("title")?.textContent || "",
      detail: item.querySelector(".node-detail")?.textContent || "",
    }));
    return { nodes: nodeFacts, boardIds, loads, summaries: Array.from(element.querySelectorAll(".diagram-summary")).map(item => item.textContent || ""), text: element.textContent || "" };
  });
  const loadNodes = facts.nodes.filter(item => item.kind === "load");
  assert.equal(loadNodes.length, 4);
  for (const kw of ["11.5", "3.2", "2.4", "4"]) assert.equal(facts.loads.filter(text => text.startsWith(kw + " kW on")).length, 1);
  assert.equal(facts.boardIds.length, 2);
  assert.deepEqual([...facts.boardIds].sort(), ["DB-1", "DB-2"]);
  assert.match(facts.summaries[0], /Diagram load total 21\.1 kW; load schedule total 21\.1 kW\. Totals match\./);
  assert.match(facts.text, /Unlisted circuit X-9 is not in the circuit list/);
  assert.match(facts.text, /Board DB-2 has no listed circuit/);
  const phase = loadNodes.find(item => item.id === "3PH-1");
  assert.ok(phase);
  assert.match(phase.title, /phase 3-phase/);
  assert.match(phase.detail, /Phase 3-phase/);
  const longCircuit = facts.nodes.find(item => item.kind === "circuit" && item.id === longId);
  assert.ok(longCircuit && longCircuit.label.includes("...") && longCircuit.title.includes(longId));
  const longWay = facts.nodes.find(item => item.kind === "way" && item.id === longId);
  assert.ok(longWay && longWay.title.includes("DB-1 1, DB-1 2"));
  assert.equal(await result.locator("[data-electrical-diagram-scroll-note]").innerText(), "Scroll sideways inside this diagram to see every node.");
  const dimensions = await wrap.evaluate(item => ({ client: item.clientWidth, scroll: item.scrollWidth, page: document.documentElement.scrollWidth, viewport: innerWidth }));
  assert.ok(dimensions.page <= dimensions.viewport + 1);
  assert.ok(dimensions.scroll > dimensions.client);
  await wrap.evaluate(item => item.scrollIntoView({ block: "center", inline: "nearest" }));
  const bounds = await wrap.boundingBox();
  assert.ok(bounds);
  const wheelX = bounds.x + bounds.width / 2;
  const wheelY = bounds.y + Math.min(bounds.height / 2, 80);
  await page.mouse.move(wheelX, wheelY);
  await page.mouse.wheel(760, 0);
  await page.waitForFunction(() => {
    const element = document.querySelector("[data-electrical-single-line]");
    return Boolean(element && element.scrollLeft > 0);
  }, null, { timeout: 3000 });
  const scrollLeft = await wrap.evaluate(item => item.scrollLeft);
  assert.ok(scrollLeft > 0, "real pointer wheel scrolls the diagram");
  run.checks.push({
    id: "one-load-per-circuit-matching-total-unique-boards-unlisted-long-id-phase-and-scroll-disclosure",
    pass: true,
    total: facts.summaries[0],
    boards: facts.boardIds,
    loadCount: loadNodes.length,
    longLabel: longCircuit.label,
    scroll: dimensions,
    scrollLeft,
  });
  await wrap.scrollIntoViewIfNeeded();
  await capture(page, spec, run, "diagram-load-accounting.png", "Diagram load and schedule totals match; each load and board appears once; omissions, phase, long ID, and scroll note are visible.");

  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  const reloaded = await open(page);
  const reloadedFirst = reloaded.locator(legendSelector("Circuit identity")).locator(legendSelector("Listed circuit 1"));
  assert.equal(await reloadedFirst.getByLabel("Listed circuit", { exact: true }).inputValue(), longId);
  assert.equal(await reloaded.locator(legendSelector("Load schedule")).locator(legendSelector("Circuit load 1")).getByLabel("Circuit", { exact: true }).inputValue(), longId);
  assert.equal(await reloaded.locator(legendSelector("Board ways and spares")).locator(legendSelector("Circuit way 1")).getByLabel("Circuit", { exact: true }).inputValue(), longId);
  assert.equal(await reloaded.locator(legendSelector("Board ways and spares")).locator(legendSelector("Circuit way 2")).getByLabel("Circuit", { exact: true }).inputValue(), longId);
  await click(reloaded.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const reloadedResult = reloaded.locator('[data-electrical-result="true"]');
  await reloadedResult.waitFor();
  const total = await reloadedResult.locator("[data-electrical-single-line] .diagram-summary").first().textContent();
  assert.match(total || "", /Diagram load total 21\.1 kW; load schedule total 21\.1 kW\. Totals match\./);
  await reloadedResult.locator('[data-electrical-section="single-line-diagram"]').scrollIntoViewIfNeeded();
  await capture(page, spec, run, "diagram-after-reload.png", "After reload, the long renamed ID and linked records remain and the total still matches.");
  run.checks.push({ id: "rename-and-diagram-survive-reload", pass: true, total });
  await state.context.close();
}
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) {
    if (diagramRed) await baselineDiagram(spec, browser);
    else if (red) await baseline(spec, browser);
    else await green(spec, browser);
  }
} finally {
  await browser.close();
}
evidence.finishedAt = new Date().toISOString();
evidence.result = diagramRed ? "EXPECTED_RED: diagram duplicates loads and hides omissions" : red ? "EXPECTED_RED" : "PASS";
evidence.screenshots = evidence.runs.flatMap(run => run.screenshots);
const output = join(browserDir, diagramRed ? "N-01-diagram-red.json" : red ? "N-01-red.json" : "N-01-green.json");
writeFileSync(output, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, source: evidence.source, runs: evidence.runs.map(run => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })), browserErrors: evidence.browserErrors, httpErrors: evidence.httpErrors, output }, null, 2));
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
assert.equal(evidence.httpErrors.length, 0, "HTTP errors: " + evidence.httpErrors.join(" | "));
