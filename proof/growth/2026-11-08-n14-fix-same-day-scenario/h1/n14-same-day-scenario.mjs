// N-14 fixes (2026-11-08): one scenario on screen for the two wording fixes, with real typing and clicks. The worksheet is seeded through its own saved-draft storage from the application's own schema: ONE
// required test (insulation resistance on C1, at least 1 MOhm, source labelled not a standard), two results for it dated the SAME day (R1 0.4 MOhm first, R2 2.5 MOhm second) and one in-date instrument.
//   Step 1: Calculate: "Handover complete" (the later entry, R2, is judged) and, new, the page SAYS so: one sentence naming the test, the date, R2 as judged and R1 as set aside, and the judging note carries the
//           same-day rule. The verdict is what it was.
//   Step 2, by typing: the two measured values are swapped (R1 2.5, R2 0.4): Calculate: "Handover not complete" because R2, lower in the list, is judged and fails; the same-day sentence still names R2 as judged
//           and R1 as set aside, so the person can see why.
//   Step 3, by typing: a third result is added for circuit "c1" (lower case) on an earlier day: Calculate: the finding says the result is not for a required test AND that it differs from the required
//           insulation resistance test on circuit C1 only in letter case or invisible characters.
//   Step 4, by typing: the third result's circuit is "C1" followed by a zero-width space, which looks like C1 on screen: the same clause explains it.
// No source file is changed by this script; the checks hold the new words, so they go red on the pre-fix source.
//
// Usage: node n14-same-day-scenario.mjs <baseUrl>      (headless; desktop 1280x800, tablet 834x1112 and a phone look 390x844; captures in runs/<viewport>/)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import {
  createEmptyElectricalForm, createEmptyElectricalTestInstrument, createEmptyElectricalTestRequirement, createEmptyElectricalTestResult, electricalFormSchema,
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
const ZERO_WIDTH_SPACE = String.fromCharCode(0x200b);

function seedForm() {
  const f = createEmptyElectricalForm();
  f.testRequirements = [{ ...createEmptyElectricalTestRequirement(), circuitId: "C1", testType: "insulation resistance", direction: "at-least", limit: op("1", "SYNTHETIC limit, not a standard"), unit: "MOhm" }];
  const result = (resultId, measured) => ({ ...createEmptyElectricalTestResult(), resultId, circuitId: "C1", testType: "insulation resistance", measured, unit: "MOhm", testedOn: "2026-10-01", testedBy: "Synthetic Tester", instrumentId: "INS-1" });
  f.testResults = [result("R1", "0.4"), result("R2", "2.5")];
  f.testInstruments = [{ ...createEmptyElectricalTestInstrument(), instrumentId: "INS-1", calibrationDueOn: "2026-12-31" }];
  return electricalFormSchema.parse(f);
}

const evidence = {
  schema: "xray.electrical.n14-same-day-scenario/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]), fileStatus: git(["status", "--porcelain", "--", "src/studio/industries/electrical"]) },
  fixture: "Synthetic: one required insulation resistance test on C1 (limit labelled not a standard), two results dated the same day, one in-date instrument; no source plan, no external standard.",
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
  const run = { viewport, checks: [], screenshots: [], texts: {} };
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
  const sameDay = form.locator("[data-test-same-day-results]");
  const field = (index, name) => form.locator(`input[id$="-rs-${index}-${name}"]`);
  const calculate = async () => { await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true })); await handover.waitFor(); };
  const centre = async (locator, label) => {
    await locator.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    const inside = await locator.evaluate((element, size) => { const box = element.getBoundingClientRect(); return box.top >= 0 && box.bottom <= size.height && box.left >= 0 && box.right <= size.width; }, { width: viewport.width, height: viewport.height });
    check(`${label}-is-inside-the-captured-view`, inside);
  };
  const noOverflow = async (label) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${label}-no-sideways-overflow-of-the-page`, overflow <= 1, overflow);
  };
  const ruleSentence = "Where a test has several results the latest test date is the one judged. If two are dated the same day, the one lower in the list is judged and the other is set aside.";
  const sameDaySentence = "For the insulation resistance test on circuit C1, results R1 and R2 are both dated 2026-10-01. R2, lower in the list, is judged; R1 is set aside.";

  // Step 1: seeded, two results on the same day, failing first, passing second
  await calculate();
  const text1 = norm(await handover.innerText());
  run.texts.step1 = text1;
  check("step1-handover-complete-the-later-entry-is-judged", /Handover complete: 1 of 1 required tests are recorded, inside your limit, in your unit and with an in-date instrument\./.test(text1), text1.slice(0, 220));
  check("step1-the-page-names-the-judged-and-the-set-aside-result (goes red on the source before the fix)", text1.includes(sameDaySentence), text1.slice(0, 520));
  check("step1-the-judging-note-carries-the-same-day-rule", text1.includes(ruleSentence), text1.slice(-420));
  await centre(sameDay, "step1-same-day-list");
  await noOverflow("step1");
  await capture(page, run, viewport, "01-same-day-complete-and-named.png", "Two results on one day, the passing one lower in the list: complete, and the page names R2 as judged and R1 as set aside");

  // Step 2: swap the two measured values by typing: R1 2.5, R2 0.4
  await fill(field(0, "measured"), "2.5");
  await fill(field(1, "measured"), "0.4");
  await waitSaved(page);
  await calculate();
  const text2 = norm(await handover.innerText());
  run.texts.step2 = text2;
  check("step2-handover-not-complete-the-failing-lower-entry-is-judged", /Handover not complete: 0 of 1 required tests are recorded, inside your limit, in your unit and with an in-date instrument\./.test(text2) && text2.includes("Test result R2: 0.4 is not at least your limit of 1."), text2.slice(0, 260));
  check("step2-the-page-still-names-R2-as-judged-and-R1-as-set-aside", text2.includes(sameDaySentence), text2.slice(0, 520));
  await centre(sameDay, "step2-same-day-list");
  await capture(page, run, viewport, "02-same-day-not-complete-and-named.png", "The two values swapped: R2, lower in the list, is judged and fails; the page still says R2 is judged and R1 is set aside");

  // Step 3: add a third result for circuit "c1" (lower case) on an earlier day
  await click(form.getByRole("button", { name: "Add test result", exact: true }));
  await field(2, "id").waitFor();
  await fill(field(2, "id"), "R3");
  await fill(field(2, "circuit"), "c1");
  await fill(field(2, "type"), "insulation resistance");
  await fill(field(2, "measured"), "2.5");
  await fill(field(2, "unit"), "MOhm");
  await fill(field(2, "date"), "2026-09-01");
  await fill(field(2, "by"), "Synthetic Tester");
  await fill(field(2, "instrument"), "INS-1");
  await waitSaved(page);
  await calculate();
  const lookAlike = "Test result R3 is for the insulation resistance test on circuit c1, which is not on your list of required tests. It differs from the required insulation resistance test on circuit C1 only in letter case or invisible characters.";
  const text3 = norm(await handover.innerText());
  run.texts.step3 = text3;
  check("step3-the-finding-says-it-looks-like-the-required-test (goes red on the source before the fix)", text3.includes(lookAlike), text3.slice(0, 700));
  check("step3-an-earlier-dated-result-is-not-a-same-day-case", text3.includes(sameDaySentence) && !/R3, lower in the list/.test(text3), text3.slice(0, 700));
  await centre(handover.locator("li", { hasText: "Test result R3 is for" }), "step3-finding");
  await capture(page, run, viewport, "03-lower-case-circuit-looks-like-the-required-test.png", "A result for c1 against the required C1: the finding says they differ only in letter case or invisible characters");

  // Step 4: the third result's circuit is "C1" followed by a zero-width space (it reads C1 on screen)
  await fill(field(2, "circuit"), "C1" + ZERO_WIDTH_SPACE);
  await waitSaved(page);
  await calculate();
  const text4 = norm(await handover.innerText());
  run.texts.step4 = text4;
  check("step4-the-clause-explains-a-circuit-that-reads-the-same-on-screen", text4.includes("Test result R3 is for the insulation resistance test on circuit C1" + ZERO_WIDTH_SPACE + ", which is not on your list of required tests. It differs from the required insulation resistance test on circuit C1 only in letter case or invisible characters."), text4.slice(0, 700));
  await centre(handover.locator("li", { hasText: "Test result R3 is for" }), "step4-finding");
  await noOverflow("step4");
  await capture(page, run, viewport, "04-invisible-character-explained.png", "A result for 'C1' plus an invisible character: the page says the two differ only in an invisible character");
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
// The step 4 text holds a real zero-width space; the result file is written with every non-ASCII character escaped so that it stays ASCII.
const BACKSLASH = String.fromCharCode(92);
const asciiJson = JSON.stringify(evidence, null, 2).split("").map((character) => (character.charCodeAt(0) > 126 ? BACKSLASH + "u" + character.charCodeAt(0).toString(16).padStart(4, "0") : character)).join("");
writeFileSync(join(h1Dir, "results.json"), asciiJson);
console.log(JSON.stringify({ verdict: evidence.verdict, failure: evidence.failure, summary: evidence.summary, browserErrors: evidence.browserErrors.length, httpFailures: evidence.httpFailures.length }, null, 2));
if (failure || evidence.browserErrors.length || evidence.httpFailures.length) process.exit(1);
