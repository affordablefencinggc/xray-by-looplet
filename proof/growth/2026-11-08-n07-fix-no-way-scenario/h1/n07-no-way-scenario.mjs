// N-07 fix (2026-11-08): one scenario on screen for the first fix, "one omission is one finding". A three-phase circuit that is listed in the load schedule and has NO way at all used to give four findings
// ("has no way in the board schedule" and then "no way recorded for phase L1", "L2" and "L3"); it now gives the one. The worksheet is seeded through its own saved-draft storage (the form comes from the
// application's own schema): board DB-1 (12 ways), circuits C1, C2 and C4 on their ways, and C3 (6 kW, three-phase) listed in the load schedule with no way. Step 1: Calculate: the join section lists exactly one
// finding, "Circuit C3 is on board DB-1 in the load schedule but has no way in the board schedule.", and says phase agreement could not be checked (nothing was compared). Step 2, by typing: ONE way for C3 on
// phase L1 is added: Calculate: the per-phase check runs again because the circuit now has a way, so the join lists "Three-phase circuit C3 has no way recorded for phase L2" and "... L3" and no longer the
// no-way finding. No source file is changed by this script.
//
// Usage: node n07-no-way-scenario.mjs <baseUrl>      (headless; desktop 1280x800, tablet 834x1112 and a phone look 390x844; captures in runs/<viewport>/)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, electricalFormSchema } from "../../../../src/studio/industries/electrical/electricalForm.ts";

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
const op = (value, source = "SYNTHETIC scenario figure") => ({ value, sourceReference: source });
const blank = () => ({ value: "", sourceReference: "" });

function seedForm() {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: op("20", "SYNTHETIC threshold, not a standard"), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  const loads = [["C1", "9", "L1"], ["C2", "3", "L2"], ["C4", "1", "L3"], ["C3", "6", "3-phase"]];
  f.loads = loads.map(([circuitId, kw, phase]) => ({ ...createEmptyElectricalLoad(), circuitId, boardId: "DB-1", phase, connectedKw: op(kw, "SYNTHETIC load schedule") }));
  const way = (circuitId, wayNumber, phase) => ({ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId, wayNumber, phase, sourceReference: "SYNTHETIC way row" });
  f.assignments = [way("C1", "1", "L1"), way("C2", "2", "L2"), way("C4", "6", "L3")];
  return electricalFormSchema.parse(f);
}

const evidence = {
  schema: "xray.electrical.n07-no-way-scenario/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]), fileStatus: git(["status", "--porcelain", "--", "src/studio/industries/electrical"]) },
  fixture: "Synthetic board DB-1 (12 ways), circuits C1, C2, C4 on their ways and a three-phase C3 (6 kW) with no way; no source plan, no external standard.",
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
const norm = (text) => text.replace(/\s+/g, " ").trim();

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

  const join = form.locator('[data-electrical-section="circuit-board-join"]');
  const noOverflow = async (label) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${label}-no-sideways-overflow-of-the-page`, overflow <= 1, overflow);
  };

  // Step 1: C3 is a three-phase circuit in the load schedule with no way at all
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await join.waitFor();
  const join1 = norm(await join.innerText());
  const noWaySentence = "Circuit C3 is on board DB-1 in the load schedule but has no way in the board schedule.";
  check("no-way-the-join-names-the-omission-once", join1.split(noWaySentence).length - 1 === 1, join1.slice(0, 420));
  check("no-way-no-finding-for-phase-L1-L2-or-L3", !/has no way recorded for phase/.test(join1), join1.slice(0, 420));
  check("no-way-exactly-one-finding-in-the-list (goes red the day the per-phase check runs again for a circuit with no way)", (await join.locator("li").count()) === 1, await join.locator("li").count());
  check("no-way-the-heading-says-phase-agreement-could-not-be-checked (nothing was compared)", /have differences\. Phase agreement could not be checked for every assignment because phase details are not stated\./.test(join1), join1.slice(0, 260));
  await join.scrollIntoViewIfNeeded();
  await noOverflow("no-way");
  await capture(page, run, viewport, "01-three-phase-circuit-with-no-way-one-finding.png", "C3 three-phase with no way: the join section lists one finding");

  // Step 2: type ONE way for C3 on phase L1: the per-phase check applies again
  await click(form.getByRole("button", { name: "Add circuit way", exact: true }));
  await form.locator('input[id$="-way-3-board"]').waitFor();
  await fill(form.locator('input[id$="-way-3-board"]'), "DB-1");
  await fill(form.locator('input[id$="-way-3-circuit"]'), "C3");
  await fill(form.locator('input[id$="-way-3-number"]'), "3");
  await form.locator('select[id$="-way-3-phase"]').selectOption("L1");
  await waitSaved(page);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await join.waitFor();
  const join2 = norm(await join.innerText());
  check("one-way-the-join-lists-the-two-missing-phases", /Three-phase circuit C3 has no way recorded for phase L2 on board DB-1\./.test(join2) && /Three-phase circuit C3 has no way recorded for phase L3 on board DB-1\./.test(join2) && !/for phase L1/.test(join2), join2.slice(0, 420));
  check("one-way-the-no-way-finding-is-gone", !join2.includes(noWaySentence), join2.slice(0, 420));
  check("one-way-exactly-two-findings-in-the-list", (await join.locator("li").count()) === 2, await join.locator("li").count());
  check("one-way-the-heading-says-the-schedules-do-not-agree", /The load schedule and the board schedule do not agree\./.test(join2), join2.slice(0, 200));
  await join.scrollIntoViewIfNeeded();
  await noOverflow("one-way");
  await capture(page, run, viewport, "02-three-phase-circuit-with-one-way-two-missing-phases.png", "C3 three-phase with one way on L1: the join lists the two missing phases");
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
evidence.summary = evidence.runs.map((run) => ({ viewport: run.viewport.name, checks: run.checks.length, passed: run.checks.filter((c) => c.pass).length, screenshots: run.screenshots.length }));
writeFileSync(join(h1Dir, "results.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ verdict: evidence.verdict, failure: evidence.failure, summary: evidence.summary, browserErrors: evidence.browserErrors.length, httpFailures: evidence.httpFailures.length }, null, 2));
if (failure || evidence.browserErrors.length || evidence.httpFailures.length) process.exit(1);
