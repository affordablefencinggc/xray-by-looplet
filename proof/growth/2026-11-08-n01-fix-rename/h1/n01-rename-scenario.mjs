// DERIVED COPY (N-01 fix, 2026-11-08): the N-01 analysis scenario (proof/growth/2026-11-08-n01-analysis-rename-scenario/h1/n01-rename-scenario.mjs) UPDATED FOR THE FIX. The analysis showed the registry rename leaving the containment
// cable table row on the old id so that the next Calculate stopped. The rename now reaches the cable table row, so the two checks the analysis marked ("goes red the day the rename reaches it") are turned round and steps 3 and 4 show the
// calculation keeping its result: the circuit list row is renamed C1 -> C9 by typing, the load row, the route AND the cable table row follow, Calculate gives the same fill as before, and the rename and the fill survive a reload.
// Exact change: diffs/n01-rename-scenario.mjs.diff. Nothing outside the marked steps differs.
//
// Usage: node n01-rename-scenario.mjs <baseUrl>      (headless; desktop 1280x800, tablet 834x1112 and a phone look 390x844; captures in runs/<viewport>/)
// The worksheet is seeded through its own saved-draft storage (the form comes from the application's own schema), then every step is a real click or real typing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createEmptyElectricalForm, electricalFormSchema } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const h1Dir = import.meta.dirname;
const repoRoot = resolve(h1Dir, "..", "..", "..", "..");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const runRoot = join(h1Dir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "phone-look-390x844", width: 390, height: 844 },
];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const OLD = "C1", NEW = "C9";
const op = (value) => ({ value, sourceReference: "SYNTHETIC scenario figure" });
const blank = () => ({ value: "", sourceReference: "" });

// The seed: one board, one circuit in the circuit list and the load schedule, one containment route and a cable table with a single row for the circuit. Synthetic figures only.
function seedForm() {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board note", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = [{ circuitId: OLD, boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = [{ circuitId: OLD, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC register row" }];
  f.containmentRoutes = [{ routeId: "R1", circuitIds: OLD, allowanceM: op("1"), planBinding: null, usableAreaMm2: op("1000"), maximumFillPercent: op("40") }];
  f.containmentSegments = [{ routeId: "R1", segmentId: "S1", lengthM: op("10") }];
  f.containmentCableTable = { tableId: "SYNTHETIC-CABLES", revision: "1", sourceReference: "SYNTHETIC scenario table", cables: [{ cableId: "CAB-1", circuitId: OLD, count: "2", diameterMm: op("12") }] };
  return electricalFormSchema.parse(f);
}

const evidence = {
  schema: "xray.electrical.n01-rename-scenario-fixed/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]) },
  fixture: "Synthetic board DB-1, circuit C1 (renamed to C9), one containment route R1 and one cable table row; no source plan, no external standard.",
  runs: [],
  browserErrors: [],
  httpFailures: [],
};

async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function fill(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); }
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}
async function waitSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
}
async function capture(page, run, viewport, file, label) {
  const path = join(runRoot, viewport.name, file);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, animations: "disabled" });
  const item = { file: `runs/${viewport.name}/${file}`, label, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length, sha256: sha256(bytes) };
  assert.deepEqual([item.width, item.height], [viewport.width, viewport.height]);
  run.screenshots.push(item);
}
const inView = async (locator, viewport) => { const box = await locator.boundingBox(); return !!box && box.y >= 0 && box.y + box.height <= viewport.height && box.x >= 0 && box.x + box.width <= viewport.width; };

async function journey(browser, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const check = (id, pass, detail) => { run.checks.push({ id, pass: !!pass, ...(detail === undefined ? {} : { detail }) }); assert.ok(pass, `${viewport.name}: ${id}${detail === undefined ? "" : " " + JSON.stringify(detail)}`); };
  page.on("response", (response) => { if (response.status() >= 400) evidence.httpFailures.push({ viewport: viewport.name, status: response.status(), url: response.url() }); });
  page.on("console", (message) => { if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) evidence.browserErrors.push(`${viewport.name} console: ${message.text()}`); });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${viewport.name} page: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  check("browser-is-headless", /HeadlessChrome|headless/i.test(await page.evaluate(() => navigator.userAgent)));

  // make the application write its own saved draft, then replace the form in it with the synthetic seed and reload
  let form = await openElectrical(page);
  await click(form.getByRole("button", { name: "Add listed circuit", exact: true }));
  await waitSaved(page);
  const seeded = await page.evaluate((formJson) => {
    const key = Object.keys(localStorage).find((candidate) => candidate.startsWith("xray.industry-drafts.v1:"));
    if (!key) return false;
    const library = JSON.parse(localStorage.getItem(key));
    library.drafts.electrical.form = JSON.parse(formJson);
    localStorage.setItem(key, JSON.stringify(library));
    return true;
  }, JSON.stringify(seedForm()));
  check("seed-written-to-the-saved-draft", seeded);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);

  const registry = form.locator('input[id$="-ic-0-id"]');
  const loadCircuit = form.locator('input[id$="-load-0-circuit"]');
  const routeCircuits = form.locator('input[id$="-cr-0-circuits"]');
  const cableCircuit = form.locator('input[id$="-ct-0-circuit"]');
  const values = async () => ({ registry: await registry.inputValue(), load: await loadCircuit.inputValue(), route: await routeCircuits.inputValue(), cable: await cableCircuit.inputValue() });
  const before = await values();
  check("seeded-form-names-C1-in-four-places", JSON.stringify(before) === JSON.stringify({ registry: OLD, load: OLD, route: OLD, cable: OLD }), before);

  // 1. the calculation works before the rename
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await form.locator("[data-electrical-result]").waitFor();
  const fillBefore = (await form.locator("[data-electrical-containment-fill]").innerText()).replace(/\s+/g, " ");
  check("before-the-rename-containment-fill-is-calculated", /22\.6/.test(fillBefore), fillBefore);
  check("before-the-rename-no-error-sentence", (await form.locator('[data-electrical-error="true"]').count()) === 0);
  await form.locator("[data-electrical-containment-fill]").scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "01-before-rename-fill-calculated.png", "containment fill calculated for C1");

  // 2. rename C1 -> C9 in the circuit list row by typing
  await fill(registry, NEW);
  await registry.press("Tab");
  await page.waitForFunction((id) => document.querySelector('input[id$="-load-0-circuit"]')?.value === id, NEW);
  await waitSaved(page);
  const after = await values();
  check("rename-reached-the-load-row-and-the-route", after.registry === NEW && after.load === NEW && after.route === NEW, after);
  check("rename-reached-the-cable-table-row-too", after.cable === NEW, after);
  check("no-rename-refusal-was-shown", (await form.locator("[data-circuit-rename-error]").count()) === 0);
  await cableCircuit.scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "02-after-rename-cable-row-now-C9.png", "cable table row names C9 after the rename");

  // 3. Calculate again: the calculation still works and gives the same fill
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await form.locator("[data-electrical-result]").waitFor();
  check("calculate-after-the-rename-shows-no-error-line", (await form.locator('[data-electrical-error="true"]').count()) === 0);
  const fillAfter = (await form.locator("[data-electrical-containment-fill]").innerText()).replace(/\s+/g, " ");
  check("the-fill-after-the-rename-is-the-fill-before-it", fillAfter === fillBefore, { fillBefore, fillAfter });
  const containmentText = (await form.locator('[data-electrical-section="containment"]').innerText()).replace(/\s+/g, " ");
  check("the-containment-tables-name-C9-and-not-C1", /C9/.test(containmentText) && !/(^|[^A-Za-z0-9-])C1([^A-Za-z0-9-]|$)/.test(containmentText), containmentText.slice(0, 240));
  await form.locator("[data-electrical-containment-fill]").scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "03-calculate-after-rename-fill-unchanged.png", "fill calculated for C9, the same as before the rename");

  // 4. the rename is saved: after a reload the cable table row still says C9 and the calculation still gives the same fill
  await waitSaved(page);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);
  check("after-a-reload-the-cable-table-row-still-says-C9", (await cableCircuit.inputValue()) === NEW);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await form.locator("[data-electrical-result]").waitFor();
  const fillReloaded = (await form.locator("[data-electrical-containment-fill]").innerText()).replace(/\s+/g, " ");
  check("after-a-reload-the-fill-is-still-the-same-and-there-is-no-error-line", fillReloaded === fillBefore && (await form.locator('[data-electrical-error="true"]').count()) === 0, fillReloaded);
  await form.locator("[data-electrical-containment-fill]").scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "04-after-reload-fill-unchanged.png", "after a reload: cable row C9 and the same fill");
  await context.close();
  return run;
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const viewport of viewports) await journey(browser, viewport);
} catch (error) { failure = error; }
await browser.close();
evidence.finishedAt = new Date().toISOString();
evidence.verdict = failure ? "failed" : "passed";
evidence.failure = failure ? String(failure.message ?? failure) : null;
const passed = evidence.runs.map((run) => ({ viewport: run.viewport.name, checks: run.checks.length, passed: run.checks.filter((c) => c.pass).length, screenshots: run.screenshots.length }));
evidence.summary = passed;
writeFileSync(join(h1Dir, "results.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ verdict: evidence.verdict, failure: evidence.failure, summary: passed, browserErrors: evidence.browserErrors.length, httpFailures: evidence.httpFailures.length }, null, 2));
if (failure || evidence.browserErrors.length || evidence.httpFailures.length) process.exit(1);
