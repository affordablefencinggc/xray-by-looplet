// N-14 analysis (2026-11-08): one scenario on screen. The register row says "Test results link to installed circuit and equipment revision" and its own remaining boundary says a result links to a circuit
// "by exact text, not to an installed equipment revision". This shows what that means on the page, with real typing and clicks. The worksheet is seeded through its own saved-draft storage from the
// application's own schema: board DB-1 with circuits C1 to C4 on ways 1 to 4 (the way of C1: device CB-1, 16 A with a not-a-standard source, equipment revision REV-A), ONE required test (insulation
// resistance on C1, at least 1 MOhm), ONE result (2.5 MOhm on 2026-10-01 with instrument INS-1, calibration due 2026-12-31). Step 1: Calculate: "Handover complete: 1 of 1 required tests ..." while C2, C3 and C4
// have no required test. Step 2: the Electrical summary (the box the CSV, JSON and print page are made from) names the way's equipment revision REV-A and carries no word of the test or the handover. Step 3:
// the equipment revision of C1's way is changed to REV-B by typing; Calculate: the handover still says complete, unchanged, and the summary now says REV-B. No source file is changed; the checks hold today's
// behaviour, so the day a result carries or checks an equipment revision, or the exports carry the test records, the marked checks go red and the scenario is updated for it.
//
// Usage: node n14-handover-scenario.mjs <baseUrl>      (headless; desktop 1280x800, tablet 834x1112 and a phone look 390x844; captures in runs/<viewport>/)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import {
  createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, createEmptyElectricalTestInstrument, createEmptyElectricalTestRequirement, createEmptyElectricalTestResult, electricalFormSchema,
} from "../../../../src/studio/industries/electrical/electricalForm.ts";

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
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  const circuits = ["C1", "C2", "C3", "C4"];
  f.loads = circuits.map((circuitId) => ({ ...createEmptyElectricalLoad(), circuitId, boardId: "DB-1", phase: "L1", connectedKw: op("1", "SYNTHETIC load schedule") }));
  f.assignments = circuits.map((circuitId, index) => ({ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId, wayNumber: String(index + 1), phase: "L1", sourceReference: "SYNTHETIC way row",
    ...(index === 0 ? { deviceId: "CB-1", equipmentRatingA: op("16", "SYNTHETIC TEST TABLE - not a standard"), equipmentRevision: "REV-A" } : {}) }));
  f.testRequirements = [{ ...createEmptyElectricalTestRequirement(), circuitId: "C1", testType: "insulation resistance", direction: "at-least", limit: op("1", "SYNTHETIC limit, not a standard"), unit: "MOhm" }];
  f.testResults = [{ ...createEmptyElectricalTestResult(), resultId: "R1", circuitId: "C1", testType: "insulation resistance", measured: "2.5", unit: "MOhm", testedOn: "2026-10-01", testedBy: "Synthetic Tester", instrumentId: "INS-1" }];
  f.testInstruments = [{ ...createEmptyElectricalTestInstrument(), instrumentId: "INS-1", calibrationDueOn: "2026-12-31" }];
  return electricalFormSchema.parse(f);
}

const evidence = {
  schema: "xray.electrical.n14-handover-scenario/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]) },
  fixture: "Synthetic board DB-1, circuits C1 to C4, one required test and one result for C1, one instrument; the equipment rating's and the limit's sources are labelled not a standard; no source plan, no external standard.",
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

  const handover = form.locator('[data-electrical-section="test-handover"]');
  const summary = form.locator('[data-electrical-summary="true"]').first();
  const noOverflow = async (label) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${label}-no-sideways-overflow-of-the-page`, overflow <= 1, overflow);
  };

  // Step 1: Calculate. One required test, one result, four circuits.
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await handover.waitFor();
  const handover1 = norm(await handover.innerText());
  check("handover-says-complete-1-of-1", /Handover complete: 1 of 1 required tests are recorded, inside your limit, in your unit and with an in-date instrument\./.test(handover1), handover1.slice(0, 260));
  const worksheetCircuits = norm(await form.locator('[data-electrical-section="load-schedule"]').innerText());
  check("the-worksheet-holds-four-circuits-C1-to-C4 (the handover names only C1; it says nothing of C2 to C4)", ["C1", "C2", "C3", "C4"].every((id) => worksheetCircuits.includes(id)) && !/C2|C3|C4/.test(handover1), { handover: handover1.slice(0, 200) });
  await handover.scrollIntoViewIfNeeded();
  await noOverflow("handover");
  await capture(page, run, viewport, "01-handover-complete-with-three-circuits-untested.png", "Handover complete: 1 of 1 required tests, with C2 to C4 on the worksheet and no required test for them");

  // Step 2: the Electrical summary carries the way's equipment revision and nothing about the test
  await summary.waitFor();
  const summary1 = norm(await summary.innerText());
  check("summary-names-the-way-equipment-revision-REV-A", /REV-A/.test(summary1), summary1.slice(0, 200));
  check("summary-carries-no-test-requirement-result-instrument-or-handover (goes red the day the exports carry the test records)", !/insulation|R1\b|INS-1|Synthetic Tester|handover|calibration|MOhm|2\.5/i.test(summary1), summary1.length);
  run.texts = { handoverBefore: handover1, summaryBefore: summary1 };
  // the capture must show the words the check reads: centre the C1 card's "REV-A" in the view (the summary is a tall box)
  const revisionWord = summary.getByText("REV-A", { exact: false }).first();
  await revisionWord.waitFor();
  await revisionWord.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  check("REV-A-is-inside-the-captured-view", await revisionWord.evaluate((element, size) => { const box = element.getBoundingClientRect(); return box.top >= 0 && box.bottom <= size.height && box.left >= 0 && box.right <= size.width; }, { width: viewport.width, height: viewport.height }));
  await capture(page, run, viewport, "02-summary-names-REV-A-and-no-test.png", "The Electrical summary names the way's equipment revision REV-A and carries no test or handover");

  // Step 3: change the equipment revision by typing; Calculate; the handover is unchanged
  const revisionField = form.locator('input[id$="-way-0-revision"]');
  await fill(revisionField, "REV-B");
  await waitSaved(page);
  check("the-typed-equipment-revision-is-REV-B", (await revisionField.inputValue()) === "REV-B");
  await revisionField.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  check("the-typed-field-is-inside-the-captured-view", await revisionField.evaluate((element, size) => { const box = element.getBoundingClientRect(); return box.top >= 0 && box.bottom <= size.height && box.left >= 0 && box.right <= size.width; }, { width: viewport.width, height: viewport.height }));
  await capture(page, run, viewport, "02b-typed-REV-B-in-the-way-equipment-revision-field.png", "REV-B typed into the Equipment revision field of C1's way (the result recorded REV-A nowhere)");
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await handover.waitFor();
  const handover2 = norm(await handover.innerText());
  check("handover-unchanged-after-the-revision-change (goes red the day a result is judged against the equipment revision)", handover2 === handover1, { before: handover1.slice(0, 160), after: handover2.slice(0, 160) });
  const summary2 = norm(await summary.innerText());
  check("summary-now-names-REV-B", /REV-B/.test(summary2) && !/REV-A/.test(summary2), summary2.slice(0, 200));
  await handover.scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "03-handover-unchanged-after-the-equipment-revision-changed.png", "After the equipment revision of C1's way is typed as REV-B the handover still says complete");
  run.texts.handoverAfter = handover2;
  run.texts.summaryAfter = summary2;
  const revisionWordB = summary.getByText("REV-B", { exact: false }).first();
  await revisionWordB.waitFor();
  await revisionWordB.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
  check("REV-B-is-inside-the-captured-view", await revisionWordB.evaluate((element, size) => { const box = element.getBoundingClientRect(); return box.top >= 0 && box.bottom <= size.height && box.left >= 0 && box.right <= size.width; }, { width: viewport.width, height: viewport.height }));
  await capture(page, run, viewport, "04-summary-now-names-REV-B.png", "The Electrical summary now names REV-B; still no test");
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
