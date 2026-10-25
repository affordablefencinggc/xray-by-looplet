import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const h1Dir = import.meta.dirname;
const repoRoot = resolve(h1Dir, "..", "..", "..", "..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find(arg => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const runRoot = join(h1Dir, red ? "runs-red" : "runs-green");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const longId = "SYNTHETIC-CIRCUIT-" + "W".repeat(70);
const boardCsv = "board,total ways\nDB-1,16";
const loadCsv = [
  "circuit,board,way,load kw,circuit phase,way phase",
  "SYNTH-LGT-2,DB-1,1,2,L1,L1",
  "SYNTH-PUMP-3,DB-1,2,3,L2,L2",
  "SYNTH-LOAD-1,DB-1,3,1,L3,L3",

].join("\n");
const evidence = {
  schema: "xray.electrical.n01-register-edges/v1",
  mode: red ? "expect-red" : "green",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]) },
  fixture: "Synthetic DB-1, circuit register rows and load/way CSV only; no source plan or external standard.",
  runs: [],
  browserErrors: [],
  httpFailures: [],
};

function legend(name) { return `fieldset:has(> legend:text-is("${name}"))`; }
async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function fill(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); }
async function addRow(form, parentName, buttonName, childName) {
  const parent = form.locator(legend(parentName));
  await click(parent.getByRole("button", { name: buttonName, exact: true }));
  const row = parent.locator(legend(childName)).last();
  await row.waitFor();
  return row;
}
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate(element => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}
async function addCircuit(form, index, id) {
  const row = await addRow(form, "Circuit identity", "Add listed circuit", `Listed circuit ${index + 1}`);
  await fill(row.getByLabel("Listed circuit", { exact: true }), id);
  await fill(row.getByLabel("Listed circuit board", { exact: true }), "DB-1");
  await fill(row.getByLabel("Listed circuit description", { exact: true }), `Synthetic ${id}`);
  await fill(row.getByLabel("Listed circuit source reference", { exact: true }), `Synthetic register row ${index + 1}`);
  return row;
}
async function waitSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
}
function inViewport(box, viewport) {
  return !!box && box.y >= 0 && box.y + box.height <= viewport.height;
}
async function capture(page, run, viewport, file, label) {
  const path = join(runRoot, viewport.name, file);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, animations: "disabled" });
  const item = {
    file: (red ? "runs-red/" : "runs-green/") + viewport.name + "/" + file,
    label,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bytes: bytes.length,
    sha256: sha256(bytes),
  };
  assert.deepEqual([item.width, item.height], [viewport.width, viewport.height]);
  run.screenshots.push(item);
}
async function makeFixture(page, run) {
  const form = await openElectrical(page);
  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  const loadBox = form.locator("[data-load-schedule-import]");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
  const ids = [
    "SYNTH-LGT-1",
    "SYNTH-PUMP-1",
    longId,
    "SYNTH-CIRCUIT-3",
    "SYNTH-CIRCUIT-4",
    "SYNTH-CIRCUIT-5",
    "SYNTH-CIRCUIT-6",
    "SYNTH-CIRCUIT-7",
  ];
  for (let index = 0; index < ids.length; index += 1) await addCircuit(form, index, ids[index]);
  await waitSaved(page);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  const reloaded = await openElectrical(page);
  assert.equal(await reloaded.locator('input[id$="-ic-0-id"]').inputValue(), "SYNTH-LGT-1");
  assert.equal(await reloaded.locator('input[id$="-load-0-circuit"]').inputValue(), "SYNTH-LGT-2");
  run.checks.push({ id: "synthetic-duplicate-candidate-survives-save-and-reload", pass: true, listedId: "SYNTH-LGT-1", scheduleOnlyId: "SYNTH-LGT-2" });
  return reloaded;
}
async function inspectNotice(page, idSelector, viewport) {
  const notice = page.locator("[data-circuit-rename-error]");
  await notice.waitFor();
  const box = await notice.boundingBox();
  return {
    text: (await notice.innerText()).replace(/\s+/g, " "),
    role: await notice.getAttribute("role"),
    visible: inViewport(box, viewport),
    box,
    inputValue: await page.locator(idSelector).inputValue(),
    invalid: await page.locator(idSelector).getAttribute("aria-invalid"),
  };
}
async function journey(browser, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("response", response => { if (response.status() >= 400) evidence.httpFailures.push({ viewport: viewport.name, status: response.status(), url: response.url() }); });
  page.on("console", message => { if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) evidence.browserErrors.push(`${viewport.name} console: ${message.text()}`); });
  page.on("pageerror", error => evidence.browserErrors.push(`${viewport.name} page: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  assert.match(await page.evaluate(() => navigator.userAgent), /HeadlessChrome|headless/i, "browser is headless");
  let form = await makeFixture(page, run);
  const savedDraft = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(candidate => candidate.startsWith("xray.industry-drafts.v1:"));
    if (!key) throw new Error("Synthetic electrical draft storage key was not found");
    return { key, raw: localStorage.getItem(key) };
  });
  assert.ok(savedDraft.raw);
  await page.evaluate(({ key, raw }) => {
    const library = JSON.parse(raw);
    const circuits = library.drafts.electrical.form.identityCircuits;
    if (!Array.isArray(circuits) || circuits.length < 8) throw new Error("Synthetic saved registry did not contain eight rows");
    circuits[7].circuitId = circuits[0].circuitId;
    localStorage.setItem(key, JSON.stringify(library));
  }, savedDraft);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);
  const savedDuplicate = form.locator('input[id$="-ic-7-id"]');
  await fill(savedDuplicate, "SYNTH-SAVED-UNIQUE");
  await savedDuplicate.press("Tab");
  const savedDuplicateState = await inspectNotice(page, 'input[id$="-ic-7-id"]', viewport);
  if (red) {
    assert.equal(savedDuplicateState.role, "status");
    assert.equal(savedDuplicateState.visible, false);
    assert.equal(savedDuplicateState.inputValue, "SYNTH-LGT-1");
  } else {
    assert.equal(savedDuplicateState.role, "alert");
    assert.equal(savedDuplicateState.visible, true);
    assert.equal(savedDuplicateState.inputValue, "SYNTH-LGT-1");
    assert.match(savedDuplicateState.text, /cannot be renamed without ambiguity/i);
    assert.match(savedDuplicateState.text, /remove or rename one of the rows/i);
  }
  run.checks.push({ id: red ? "expected-red-saved-json-duplicate-refusal-is-offscreen" : "saved-json-duplicate-refusal-is-inline-and-visible", pass: true, observed: savedDuplicateState });
  await capture(page, run, viewport, "rename-refusal-notice.png", "A duplicate circuit id loaded from saved JSON is refused beside the edited row");
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), savedDraft);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);
  assert.equal(await form.locator('input[id$="-ic-7-id"]').inputValue(), "SYNTH-CIRCUIT-7");

  const loadCollision = form.locator('input[id$="-ic-0-id"]');
  await fill(loadCollision, "SYNTH-LGT-2");
  await loadCollision.press("Tab");
  let loadCollisionState;
  if (red) {
    await page.waitForFunction(() => document.querySelector('input[id$="-ic-0-id"]')?.value === "SYNTH-LGT-2");
    loadCollisionState = { accepted: true, id: await loadCollision.inputValue(), noticeCount: await form.locator("[data-circuit-rename-error]").count() };
    assert.equal(loadCollisionState.accepted, true, "baseline accepts a schedule-only circuit id collision");
    assert.equal(loadCollisionState.noticeCount, 0);
  } else {
    await page.waitForFunction(() => document.querySelector('[data-circuit-rename-error][role="alert"]') !== null);
    loadCollisionState = await inspectNotice(page, 'input[id$="-ic-0-id"]', viewport);
    assert.equal(loadCollisionState.inputValue, "SYNTH-LGT-1");
    assert.match(loadCollisionState.text, /already appears in another record/i);
    assert.match(loadCollisionState.text, /remove or rename one of the rows/i);
    assert.equal(loadCollisionState.role, "alert");
    assert.equal(loadCollisionState.visible, true);
    assert.equal(loadCollisionState.invalid, "true");
  }
  run.checks.push({ id: red ? "expected-red-schedule-only-id-is-accepted" : "schedule-only-id-refused-without-changing-register", pass: true, observed: loadCollisionState });

  const duplicateId = form.locator('input[id$="-ic-7-id"]');
  const currentFirstId = await form.locator('input[id$="-ic-0-id"]').inputValue();
  await fill(duplicateId, currentFirstId);
  await duplicateId.press("Tab");
  const registryNotice = await inspectNotice(page, 'input[id$="-ic-7-id"]', viewport);
  if (red) {
    assert.equal(registryNotice.role, "status");
    assert.equal(registryNotice.visible, false, `baseline refusal is above the edited row: ${JSON.stringify(registryNotice.box)}`);
    assert.equal(registryNotice.inputValue, "SYNTH-CIRCUIT-7");
  } else {
    assert.equal(registryNotice.role, "alert");
    assert.equal(registryNotice.visible, true);
    assert.equal(registryNotice.inputValue, "SYNTH-CIRCUIT-7");
    assert.match(registryNotice.text, /remove or rename one of the rows/i);
  }
  run.checks.push({ id: red ? "expected-red-registry-refusal-is-offscreen" : "tab-refusal-is-inline-and-scrolled-into-view", pass: true, observed: registryNotice });


  const emptyId = form.locator('input[id$="-ic-6-id"]');
  const expectedEmptyRestore = await emptyId.inputValue();
  await fill(emptyId, "");
  await click(form.locator('input[id$="-ic-6-board"]'));
  const emptyNotice = await inspectNotice(page, 'input[id$="-ic-6-id"]', viewport);
  assert.equal(emptyNotice.inputValue, expectedEmptyRestore);
  if (red) {
    assert.equal(emptyNotice.role, "status");
    assert.equal(emptyNotice.visible, false);
  } else {
    assert.equal(emptyNotice.role, "alert");
    assert.equal(emptyNotice.visible, true);
    assert.match(emptyNotice.text, /cannot be empty/i);
  }
  run.checks.push({ id: red ? "expected-red-empty-id-refusal-is-offscreen-after-click" : "click-away-empty-id-refusal-is-inline", pass: true, observed: emptyNotice });

  const caseId = form.locator('input[id$="-ic-1-id"]');
  await fill(caseId, "synth-pump-3");
  await caseId.blur();
  let caseState;
  if (red) {
    await page.waitForFunction(() => document.querySelector('input[id$="-ic-1-id"]')?.value === "synth-pump-3");
    caseState = { accepted: true, id: await caseId.inputValue() };
    assert.equal(caseState.accepted, true, "baseline accepts case-only collision with a schedule row");
  } else {
    const state = await inspectNotice(page, 'input[id$="-ic-1-id"]', viewport);
    caseState = state;
    assert.equal(state.inputValue, "SYNTH-PUMP-1");
    assert.equal(state.role, "alert");
    assert.equal(state.visible, true);
    assert.match(state.text, /without case/i);
  }
  run.checks.push({ id: red ? "expected-red-case-only-collision-is-accepted" : "blur-case-only-collision-is-refused", pass: true, observed: caseState });

  const circuitIdentity = form.locator(legend("Circuit identity"));
  const newRow = await addRow(form, "Circuit identity", "Add listed circuit", "Listed circuit 9");
  const newId = newRow.getByLabel("Listed circuit", { exact: true });
  await fill(newId, "SYNTH-LOAD-1");
  await newId.press("Enter");
  let newRowState;
  if (red) {
    await page.waitForFunction(() => document.querySelector('input[id$="-ic-8-id"]')?.value === "SYNTH-LOAD-1");
    newRowState = { accepted: true, id: await newId.inputValue(), formError: (await form.locator("[data-electrical-error]").innerText().catch(() => "")).replace(/\s+/g, " ") };
    assert.equal(newRowState.accepted, true, "baseline accepts an id that already appears only in the imported schedule");
  } else {
    const state = await inspectNotice(page, 'input[id$="-ic-8-id"]', viewport);
    newRowState = state;
    assert.equal(state.inputValue, "");
    assert.equal(state.role, "alert");
    assert.equal(state.visible, true);
    assert.match(state.text, /remove or rename one of the rows/i);
  }
  run.checks.push({ id: red ? "expected-red-new-row-schedule-collision-is-accepted" : "enter-new-row-schedule-collision-is-refused", pass: true, observed: newRowState });
  await capture(page, run, viewport, "new-row-refusal.png", "A new registry row cannot reuse a circuit id already present in the saved load schedule");
  await click(newRow.getByRole("button", { name: "Remove listed circuit 9", exact: true }));

  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const diagram = form.locator('[data-electrical-section="single-line-diagram"]');
  await page.waitForFunction(() => document.querySelector('[data-electrical-section="single-line-diagram"]') || document.querySelector("[data-electrical-error]"), null, { timeout: 30000 });
  const calculateError = (await form.locator("[data-electrical-error]").innerText().catch(() => "")).replace(/\s+/g, " ");
  const identitySnapshot = await form.locator('input[id*="-ic-"][id$="-id"]').evaluateAll(inputs => inputs.map(input => ({ id: input.id, value: input.value })));
  assert.equal(calculateError, "", "diagram calculation error: " + calculateError + "; circuits: " + JSON.stringify(identitySnapshot));
  await diagram.waitFor();
  const svgRegion = diagram.locator("[data-electrical-single-line]");
  await svgRegion.waitFor();
  await svgRegion.scrollIntoViewIfNeeded();
  await svgRegion.evaluate(element => { element.scrollLeft = element.scrollWidth - element.clientWidth; });
  const diagramState = await svgRegion.evaluate((element, id) => {
    const svg = element.querySelector("svg");
    const node = [...(svg?.querySelectorAll('g[data-node-kind="circuit"]') ?? [])].find(item => item.getAttribute("data-circuit-id") === id);
    if (!svg || !node) return { found: false };
    const label = node.querySelector("text.node-label");
    const detail = node.querySelector("text.node-detail");
    const shape = node.querySelector("rect.node-shape");
    const fullTitle = node.querySelector(":scope > title")?.textContent ?? "";
    const getClip = text => {
      const ref = text?.getAttribute("clip-path") ?? "";
      const match = /^url\(#([^)]*)\)$/.exec(ref);
      const clip = match && [...(svg.querySelectorAll("clipPath") ?? [])].find(item => item.id === match[1]);
      const rect = clip?.querySelector("rect");
      return rect ? { id: clip.id, x: Number(rect.getAttribute("x")), width: Number(rect.getAttribute("width")), shapeX: Number(shape?.getAttribute("x")), shapeWidth: Number(shape?.getAttribute("width")) } : null;
    };
    return { found: true, title: fullTitle, labelClip: getClip(label), detailClip: getClip(detail), pageOverflow: document.documentElement.scrollWidth > innerWidth };
  }, longId);
  assert.equal(diagramState.found, true);
  assert.equal(diagramState.title.includes(longId), true);
  if (red) {
    assert.equal(diagramState.labelClip, null, "baseline does not clip the long node text");
  } else {
    assert.ok(diagramState.labelClip);
    assert.ok(diagramState.detailClip);
    for (const clip of [diagramState.labelClip, diagramState.detailClip]) {
      assert.ok(clip.x >= clip.shapeX);
      assert.ok(clip.x + clip.width <= clip.shapeX + clip.shapeWidth);
    }
  }
  assert.equal(diagramState.pageOverflow, false, `no page-width overflow at ${viewport.name}`);
  run.checks.push({ id: red ? "expected-red-long-label-has-no-node-clip" : "long-label-and-detail-clipped-with-full-title", pass: true, observed: diagramState });

  await capture(page, run, viewport, "long-diagram-labels.png", "The full source-linked circuit id stays in the SVG title while visible node text stays inside the node");

  const addRun = form.getByRole("button", { name: "Add voltage drop run", exact: true });
  await click(addRun);
  await click(addRun);
  const fillRun = async (index, suffix, value) => fill(form.locator(`input[id$="-vd-${index}-${suffix}"]`), value);
  for (const index of [0, 1]) {
    await fillRun(index, "circuit", `SYNTH-RUN-${index + 1}`);
    for (const [part, value] of [["voltage-value", "230"], ["voltage-ref", "SYNTHETIC TEST TABLE"], ["current-value", "10"], ["current-ref", "SYNTHETIC TEST TABLE"], ["length-value", "10"], ["length-ref", "SYNTHETIC TEST PLAN"], ["mv-value", "4"], ["mv-ref", "SYNTHETIC TEST TABLE"], ["max-value", "5"], ["max-ref", "SYNTHETIC TEST PLAN"]]) {
      if (index === 1 && part === "length-value") continue;
      await fillRun(index, part, value);
    }
  }
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  const errorText = (await form.locator("[data-electrical-error]").innerText()).replace(/\s+/g, " ");
  if (red) {
    assert.match(errorText, /Voltage drop run 2 route length:/);
  } else {
    assert.match(errorText, /Run 2 route length:/);
    assert.doesNotMatch(errorText, /Run 1 route length:/);
  }
  run.checks.push({ id: red ? "expected-red-run-2-error-uses-legacy-prefix" : "run-2-error-uses-visible-field-label", pass: true, errorText });
  await form.locator("[data-electrical-error]").scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "run-2-validation.png", "The second run validation error uses the same Run 2 label shown on the form");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, `no page-width overflow at ${viewport.name}`);
  run.checks.push({ id: "no-page-width-overflow", pass: true, overflow, viewport });
  await context.close();
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try { for (const viewport of viewports) await journey(browser, viewport); }
finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
const unexpectedHttpFailures = evidence.httpFailures.filter(item => !(new URL(item.url).pathname === "/favicon.ico" && item.status === 404));
assert.deepEqual(unexpectedHttpFailures, [], "failed app resources: " + JSON.stringify(unexpectedHttpFailures));
evidence.result = red ? "EXPECTED RED: baseline accepts schedule id collisions and leaves rename notices offscreen" : "PASS";
evidence.screenshots = evidence.runs.flatMap(run => run.screenshots);
const output = join(h1Dir, red ? "N-01-red.json" : "N-01-green.json");
writeFileSync(output, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, source: evidence.source, runs: evidence.runs.map(run => ({ viewport: run.viewport, checks: run.checks.length, screenshots: run.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));